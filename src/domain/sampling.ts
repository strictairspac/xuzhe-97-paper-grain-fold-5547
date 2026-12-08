import type { Allocation, BatchPlan, Block, QueuedRequest, State, Supplement } from '../core/types'

export const targetPairs = 3
export const deadline = '10:30'
export const supplementTime = '14:20'
export const mixingLimit = 2

export const seedBlocks: Block[] = [
  {id: 'PB-01', name: '一号大料', longEdge: 1240, shortEdge: 900, pairs: 4, note: '同批纸大块，可顺原纸长边取样。'},
  {id: 'PB-02', name: '二号大料', longEdge: 1180, shortEdge: 860, pairs: 3, note: '同批纸大块，长边略短。'},
  {id: 'PB-03', name: '三号余料', longEdge: 980, shortEdge: 760, pairs: 1, note: '边角余料，剩一对。'},
  {id: 'PB-04', name: '四号余料', longEdge: 940, shortEdge: 720, pairs: 1, note: '边角余料，剩一对。'},
  {id: 'PB-05', name: '五号料头', longEdge: 880, shortEdge: 680, pairs: 0, note: '已用完。'},
  {id: 'PB-06', name: '六号料头', longEdge: 840, shortEdge: 640, pairs: 0, note: '已用完。'},
  {id: 'PB-07', name: '七号料头', longEdge: 800, shortEdge: 600, pairs: 0, note: '已用完。'},
]

// 七块同批料 = 4 + 3 + 1 + 1 + 0 + 0 + 0 对；三批各需三对，共九对，恰好用尽。
export const seedBlocksTotal = seedBlocks.reduce((sum, block) => sum + block.pairs, 0)

export const seedPlans: BatchPlan[] = [
  {batch: '松烟灰卡', target: targetPairs, deadline},
  {batch: '美术白页', target: targetPairs, deadline},
  {batch: '山藤棕纸', target: targetPairs, deadline},
]

export const seedAllocations: Allocation[] = []

export const seedSupplements: Supplement[] = []

export type BlockStock = Block & { used: number; remaining: number }

export function defaultSampling() {
  return {
    blocks: structuredClone(seedBlocks),
    allocations: structuredClone(seedAllocations),
    queue: [] as QueuedRequest[],
    supplements: structuredClone(seedSupplements),
    invalidBatches: [] as string[],
    plans: structuredClone(seedPlans),
  }
}

export function blockStocks(state: Pick<State, 'blocks' | 'allocations'>): BlockStock[] {
  return state.blocks
    .map(block => {
      const used = state.allocations
        .filter(row => row.blockId === block.id)
        .reduce((sum, row) => sum + Math.max(0, row.pairs), 0)
      return { ...block, used, remaining: block.pairs - used }
    })
    .sort((left, right) => right.longEdge - left.longEdge || right.remaining - left.remaining
      || right.shortEdge - left.shortEdge || left.name.localeCompare(right.name, 'zh-CN'))
}

export function totalRemaining(state: Pick<State, 'blocks' | 'allocations'>) {
  return blockStocks(state).reduce((sum, block) => sum + Math.max(0, block.remaining), 0)
}

export function batchAllocations(state: Pick<State, 'allocations'>, batch: string) {
  return state.allocations.filter(row => row.batch === batch)
}

export function batchBlockIds(state: Pick<State, 'allocations'>, batch: string) {
  return [...new Set(batchAllocations(state, batch).map(row => row.blockId))]
}

export function batchBlockNames(state: Pick<State, 'blocks' | 'allocations'>, batch: string) {
  const ids = batchBlockIds(state, batch)
  return state.blocks.filter(block => ids.includes(block.id)).map(block => block.name)
}

export function batchAllocatedPairs(state: Pick<State, 'allocations'>, batch: string) {
  return batchAllocations(state, batch).reduce((sum, row) => sum + Math.max(0, row.pairs), 0)
}

export function batchTestedPairs(state: Pick<State, 'allocations'>, batch: string) {
  return batchAllocations(state, batch).reduce((sum, row) => sum + Math.max(0, Math.min(row.tested, row.pairs)), 0)
}

export function batchNeedsSupplement(state: Pick<State, 'allocations'>, batch: string) {
  return batchBlockIds(state, batch).length > mixingLimit
}

export function batchSupplement(state: Pick<State, 'supplements'>, batch: string) {
  return state.supplements.find(row => row.batch === batch)
}

/** 取样安排中的硬性失效：作废、超可用容量、对数或测数不合法。 */
export function arrangementIssues(state: Pick<State, 'blocks' | 'allocations' | 'invalidBatches'>, batch: string): string[] {
  const issues: string[] = []
  if (state.invalidBatches.includes(batch)) issues.push('取样安排已作废')
  const rows = batchAllocations(state, batch)
  if (!rows.length) issues.push('尚未排定取样')
  for (const row of rows) {
    if (row.pairs < 1) issues.push(`${row.blockId} 的分料对数不合法`)
    if (row.tested < 0 || row.tested > row.pairs) issues.push(`${row.blockId} 的已测对数超出分料对数`)
  }
  for (const block of blockStocks(state)) {
    if (block.used > block.pairs) issues.push(`${block.name} 分料 ${block.used} 对，超出可用 ${block.pairs} 对`)
  }
  return issues
}

export function arrangementInvalid(state: Pick<State, 'blocks' | 'allocations' | 'invalidBatches'>, batch: string) {
  if (state.invalidBatches.includes(batch)) return true
  const rows = batchAllocations(state, batch)
  if (rows.some(row => row.pairs < 1 || row.tested < 0 || row.tested > row.pairs)) return true
  return blockStocks(state).some(block => block.used > block.pairs)
}

/** 排定指该批已有分料记录且安排未失效。 */
export function batchScheduled(state: Pick<State, 'blocks' | 'allocations' | 'invalidBatches'>, batch: string) {
  return batchAllocations(state, batch).length > 0 && !arrangementInvalid(state, batch)
}

/** 可裁名单：只接收排定（安排未失效）且已测满三对的纸批。 */
export function batchCuttable(state: Pick<State, 'blocks' | 'allocations' | 'invalidBatches'>, batch: string) {
  return batchScheduled(state, batch) && batchTestedPairs(state, batch) >= targetPairs
}

/** 可裁且补测已完成，交接前的完整条件。 */
export function batchReady(state: Pick<State, 'blocks' | 'allocations' | 'invalidBatches' | 'supplements'>, batch: string) {
  return batchCuttable(state, batch) && supplementGate(state, batch) === ''
}

export function cuttableBatches(state: Pick<State, 'blocks' | 'allocations' | 'invalidBatches' | 'plans'>) {
  return state.plans.filter(plan => batchCuttable(state, plan.batch)).map(plan => plan.batch)
}

/**
 * 裁切交接闸门：取样安排失效（作废、超容量或对数不合法）即拒绝这批；
 * 未排定或未测满三对同样不得交接，理由单列。
 */
export function handoffGate(state: Pick<State, 'blocks' | 'allocations' | 'invalidBatches' | 'plans'>, batch: string) {
  if (!state.plans.some(plan => plan.batch === batch)) return `取样安排未排定，拒绝裁切交接：${batch}`
  if (state.invalidBatches.includes(batch) || arrangementInvalid(state, batch)) return `取样安排失效，拒绝裁切交接：${batch}`
  if (!batchAllocations(state, batch).length) return `取样安排未排定，拒绝裁切交接：${batch}`
  if (batchTestedPairs(state, batch) < targetPairs) return `未测满 ${targetPairs} 对，拒绝裁切交接：${batch}`
  return ''
}

/** 补测闸门：混用超过两块料的批次必须在午后补测，但不挡住已测满三对的可裁与交接。 */
export function supplementGate(state: Pick<State, 'allocations' | 'supplements'>, batch: string): string {
  if (!batchNeedsSupplement(state, batch)) return ''
  return batchSupplement(state, batch)?.done ? '' : `混用超过 ${mixingLimit} 块料，补测未完成，午后补测排 ${supplementTime}：${batch}`
}

/** 按原纸长边与剩余对数排出的计划表：每块料先给哪批、给几对。 */
export type SamplingRow = {
  block: BlockStock
  rows: Array<{ allocation: Allocation; block: Block }>
}

export function samplingBoard(state: Pick<State, 'blocks' | 'allocations'>): SamplingRow[] {
  return blockStocks(state).map(block => ({
    block,
    rows: state.allocations
      .filter(row => row.blockId === block.id)
      .map(allocation => ({ allocation, block: state.blocks.find(entry => entry.id === allocation.blockId) ?? block }))
      .filter(row => row.allocation.pairs > 0),
  }))
}

/** 翻转取样时，长边向折线改沿原纸短边，短边仍按原纸短边口径认。 */
export function edgeBasis(block: Block, flipped: boolean) {
  return {
    foldAlong: flipped ? '原纸短边' : '原纸长边',
    referenceShort: block.shortEdge,
    referenceLong: block.longEdge,
    note: flipped ? `翻转后短边仍按原纸短边 ${block.shortEdge} mm 认。` : `按原纸长边 ${block.longEdge} mm 取样。`,
  }
}

export type ArrangeRequest = { batch: string; pairs: number; flipped: boolean; preferredBlock?: string }
export type ArrangeOutcome = {
  blocks: Block[]
  allocations: Allocation[]
  queue: QueuedRequest[]
  supplements: Supplement[]
  error: string
  queued: boolean
}

/**
 * 按原纸长边与剩余对数依次分料；一块料可拆成多对给不同批次，
 * 但同一对只记一次，分料后立即从剩余容量中扣减。
 * 容量不足时不落料，只把申请排入队。
 */
export function arrangeBlocks(state: Pick<State, 'blocks' | 'allocations' | 'queue' | 'supplements' | 'plans'>, request: ArrangeRequest, now = new Date()): ArrangeOutcome {
  const keep = { blocks: state.blocks, allocations: state.allocations, queue: state.queue, supplements: state.supplements }
  const pairs = Math.floor(Number(request.pairs))
  if (!state.plans.some(plan => plan.batch === request.batch)) return { ...keep, error: '请选择已登记的纸批。', queued: false }
  if (!Number.isFinite(pairs) || pairs < 1) return { ...keep, error: '请填写至少一对的分料数。', queued: false }
  const stocks = blockStocks(state)
  const remaining = totalRemaining(state)
  if (remaining < pairs) {
    const queued: QueuedRequest = {
      id: crypto.randomUUID(),
      blockId: request.preferredBlock ?? '',
      batch: request.batch,
      pairs,
      flipped: request.flipped,
      at: now.toISOString(),
      reason: `可用容量不足：需 ${pairs} 对，仅余 ${remaining} 对`,
    }
    return { ...keep, queue: [...state.queue, queued], error: `容量不足，已将 ${request.batch} 的 ${pairs} 对排入队。`, queued: true }
  }
  const ordered = stocks.filter(block => block.remaining > 0)
  const preferred = ordered.find(block => block.id === request.preferredBlock)
  const order = preferred ? [preferred, ...ordered.filter(block => block.id !== preferred.id)] : ordered
  const allocations = [...state.allocations]
  let left = pairs
  for (const block of order) {
    if (left <= 0) break
    const take = Math.min(left, block.remaining)
    allocations.push({ id: crypto.randomUUID(), blockId: block.id, batch: request.batch, pairs: take, tested: 0, flipped: request.flipped })
    left -= take
  }
  const supplements = [...state.supplements]
  const blocksAfter = [...new Set(allocations.filter(row => row.batch === request.batch).map(row => row.blockId))]
  const supplement = supplements.find(row => row.batch === request.batch)
  if (blocksAfter.length > mixingLimit && !supplement) {
    supplements.push({ batch: request.batch, at: supplementTime, done: false })
  } else if (blocksAfter.length <= mixingLimit && supplement && !supplement.done) {
    // 撤回后回到两块以内，无需补测。
    return { blocks: state.blocks, allocations, queue: state.queue, supplements: supplements.filter(row => row.batch !== request.batch), error: '', queued: false }
  }
  return { blocks: state.blocks, allocations, queue: state.queue, supplements, error: '', queued: false }
}

/** 依次重试排队申请；容量恢复后按原长边次序补分。 */
export function drainQueue(state: Pick<State, 'blocks' | 'allocations' | 'queue' | 'supplements' | 'plans'>, now = new Date()) {
  let working = state
  const queue: QueuedRequest[] = []
  const errors: string[] = []
  for (const request of state.queue) {
    const outcome = arrangeBlocks(working, request, now)
    if (outcome.error) {
      queue.push(request)
      errors.push(`${request.batch}：${outcome.error}`)
      continue
    }
    working = { ...working, allocations: outcome.allocations, supplements: outcome.supplements }
  }
  return { allocations: working.allocations, supplements: working.supplements, queue, errors }
}
