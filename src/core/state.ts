import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { arrangeBlocks, batchBlockIds, defaultSampling, drainQueue, handoffGate, mixingLimit, supplementTime, type ArrangeRequest } from '../domain/sampling'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Item, Parameters, Role, Snapshot, State } from './types'

export function createWorkspace() {
  const saved = readState()
  let current: State = saved ? { ...defaultSampling(), ...saved } : { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', ...defaultSampling() }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          groups: [...new Set(items.map(item => item.group))],
          result: evaluate(items, parameters),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const run = current.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      for (const batch of run.groups ?? []) {
        const refused = handoffGate(current, batch)
        if (refused) return refused
      }
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    arrange(request: ArrangeRequest) {
      if (current.role === 'reader') return '访客仅可查看取样安排。'
      const outcome = arrangeBlocks(current, request)
      if (outcome.queued) {
        const error = commit({ ...current, queue: outcome.queue })
        return error || outcome.error
      }
      if (outcome.error) return outcome.error
      return commit({ ...current, allocations: outcome.allocations, supplements: outcome.supplements }) ?? ''
    },
    removeAllocation(allocationId: string) {
      if (current.role === 'reader') return '访客仅可查看取样安排。'
      const row = current.allocations.find(entry => entry.id === allocationId)
      if (!row) return '这条分料记录已经不存在。'
      const allocations = current.allocations.filter(entry => entry.id !== allocationId)
      const mixed = batchBlockIds({ allocations }, row.batch).length > mixingLimit
      const supplements = mixed
        ? current.supplements
        : current.supplements.filter(entry => entry.batch !== row.batch)
      return commit({ ...current, allocations, supplements }) ?? ''
    },
    testPairs(allocationId: string, tested: number) {
      if (current.role === 'reader') return '访客仅可查看取样安排。'
      const row = current.allocations.find(entry => entry.id === allocationId)
      if (!row) return '这条分料记录已经不存在。'
      const value = Math.floor(Number(tested))
      if (!Number.isFinite(value) || value < 0 || value > row.pairs) return `已测对数应在 0 到 ${row.pairs} 之间。`
      const allocations = current.allocations.map(entry => entry.id === allocationId ? { ...entry, tested: value } : entry)
      return commit({ ...current, allocations }) ?? ''
    },
    markSupplementDone(batch: string) {
      if (current.role === 'reader') return '访客仅可查看取样安排。'
      const supplements = current.supplements.map(row => row.batch === batch && !row.done
        ? { ...row, done: true, doneAt: new Date().toISOString() }
        : row)
      if (!current.supplements.some(row => row.batch === batch)) {
        supplements.push({ batch, at: supplementTime, done: true, doneAt: new Date().toISOString() })
      }
      return commit({ ...current, supplements }) ?? ''
    },
    voidArrangement(batch: string) {
      if (current.role !== 'reviewer') return '请切换到复核员作废取样安排。'
      if (current.invalidBatches.includes(batch)) return '这批取样安排已失效。'
      return commit({ ...current, invalidBatches: [batch, ...current.invalidBatches] }) ?? ''
    },
    restoreArrangement(batch: string) {
      if (current.role !== 'reviewer') return '请切换到复核员恢复取样安排。'
      return commit({ ...current, invalidBatches: current.invalidBatches.filter(name => name !== batch) }) ?? ''
    },
    drainQueue() {
      if (current.role === 'reader') return '访客仅可查看取样安排。'
      const outcome = drainQueue(current)
      return commit({ ...current, allocations: outcome.allocations, supplements: outcome.supplements, queue: outcome.queue }) ?? ''
    },
  }
}

export const workspace = createWorkspace()
