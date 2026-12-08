import type { Finding, Item, Mark, Parameters, Result } from '../core/types'

type Pair = {item: Item; difference: number; whiteDelta: number}
const show = (value: number) => value.toFixed(1)
function bounded(value: string | number | undefined, fallback: number, lower: number, upper: number) {
  const parsed = value === undefined || String(value).trim() === '' ? NaN : Number(value)
  return Number.isFinite(parsed) ? Math.min(upper, Math.max(lower, parsed)) : fallback
}
function median(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
export function evaluate(items: Item[], parameters: Parameters): Result {
  const minPairs = Math.ceil(bounded(parameters.minPairs, 3, 2, 10))
  const minDiff = bounded(parameters.minimumContrast, 9, 1, 100)
  const maxSpread = bounded(parameters.maxSpread, 12, 0, 100)
  const allowedWhite = bounded(parameters.whiteAllowance, 1, 0, 40)
  const groups = new Map<string, Pair[]>()
  const marks: Mark[] = []
  const batches: Finding[] = []
  const samples: Finding[] = []
  let agreedLong = 0
  let agreedShort = 0
  let inconsistent = 0
  let invalid = 0

  for (const item of items) {
    const {longForce, shortForce, longWhite, shortWhite} = item.values
    const [a, b, aw, bw] = [longForce, shortForce, longWhite, shortWhite].map(value => bounded(value, NaN, -Infinity, Infinity))
    const batch = groups.get(item.group) ?? []
    groups.set(item.group, batch)
    if (![a, b, aw, bw].every(Number.isFinite) || a <= 0 || b <= 0 || a > 30 || b > 30
      || aw < 0 || bw < 0 || aw > 40 || bw > 40) {
      invalid += 1
      samples.push({id: item.id, title: item.name, value: '读数有缺', detail: '补齐双向正折力和两向发白长度。', tone: 'warn'})
      continue
    }
    const difference = 200 * (b - a) / (a + b)
    batch.push({item, difference, whiteDelta: aw - bw})
  }
  for (const [name, rows] of groups) {
    const diffs = rows.map(row => row.difference)
    const mid = diffs.length ? median(diffs) : 0
    const spread = diffs.length ? Math.max(...diffs) - Math.min(...diffs) : 0
    const referenceDirection = mid >= 0 ? '长边' : '短边'
    const oppositeMark = rows.filter(row => row.whiteDelta * (mid >= 0 ? 1 : -1) > allowedWhite + 1e-9)
    const splitDirection = diffs.some(difference => difference * mid < 0)
    const issues: string[] = []
    if (rows.length < minPairs) issues.push(`至少需 ${minPairs} 对有效记录`)
    if (Math.abs(mid) < minDiff) issues.push('双向折力差偏小')
    if (spread > maxSpread || splitDirection) {
      inconsistent += 1
      issues.push(splitDirection ? '重复试条方向相反' : '折力差极差偏大')
    }
    if (Math.abs(mid) >= minDiff && oppositeMark.length) issues.push(`发白反向 ${oppositeMark.length} 对`)
    if (!issues.length) {
      if (mid > 0) agreedLong += 1
      else agreedShort += 1
    }
    const values = diffs.length ? `${rows.length} 对有效，中位折力差 ${show(mid)}%，极差 ${show(spread)} 个百分点。` : '当前没有有效试条。'
    batches.push({id: 'paper-' + name, title: name, value: issues.length ? '复核后裁切' : `折线平行${referenceDirection}`,
      detail: values + (issues.length ? `复核项：${issues.join('、')}。` : '可按此向安排装订版式。'), tone: issues.length ? 'warn' : 'good'})
    if (diffs.length) marks.push({label: name, group: '纸批中位数', value: mid, limit: mid >= 0 ? minDiff : -minDiff})
    for (const row of rows) {
      samples.push({id: row.item.id, title: row.item.name, value: `${show(row.difference)}%`,
        detail: `长边向比短边向多发白 ${show(row.whiteDelta)} mm。正折力差表示长边向省力。`,
        tone: oppositeMark.includes(row) && Math.abs(mid) >= minDiff ? 'warn' : 'neutral'})
    }
  }
  const decided = agreedLong + agreedShort
  return {
    headline: groups.size ? `${decided} 批可给折向，${groups.size - decided} 批需复核` : '请先登记同一纸批的双向试条',
    summary: '正的纸批中位差表示折线沿长边时较省力，负值表示沿短边较省力。重复方向和发白记录一并复核。',
    metrics: [
      {label: '长边折线', value: `${agreedLong} 批`, detail: '可顺原纸长边试折'},
      {label: '短边折线', value: `${agreedShort} 批`, detail: '可顺原纸短边试折'},
      {label: '重复差异', value: `${inconsistent} 批`, detail: '极差超限或至少一对方向相反'},
      {label: '读数有缺', value: `${invalid} 对`, detail: '这部分记录暂不参与折向判读'},
    ],
    findings: [...batches, ...samples],
    plot: {title: '纸批双向折力差中位数', unit: '%', variant: 'bars', marks},
  }
}
