import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {key: 'minPairs', label: '至少几对有效试条', type: 'number', min: 2, max: 10, step: 1},
  {key: 'minimumContrast', label: '最小中位折力差', unit: '%', type: 'number', min: 1, max: 100, step: 1},
  {key: 'maxSpread', label: '允许的成对差极差', unit: '百分点', type: 'number', min: 0, max: 100, step: 1},
  {key: 'whiteAllowance', label: '允许推荐向多出的发白长度', unit: 'mm', type: 'number', min: 0, max: 40, step: 0.1},
]
export const scenarios: Scenario[] = [
  {name: '课堂初筛', description: '折差中位数至少 9%，允许 12 个百分点的重复差。', values: {minPairs: 3, minimumContrast: 9, maxSpread: 12, whiteAllowance: 1}},
  {name: '封面压线', description: '封面对折的方向性须更明显，收紧重复差与折痕发白限值。', values: {minPairs: 3, minimumContrast: 16, maxSpread: 8, whiteAllowance: 0.5}},
  {name: '补样复查', description: '允许两对先复核，折力差至少 8%，但发白容差缩到 0.3 mm。', values: {minPairs: 2, minimumContrast: 8, maxSpread: 8, whiteAllowance: 0.3}},
]
