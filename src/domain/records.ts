import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {key: 'longForce', label: '长边向折力', unit: 'N', type: 'number', min: 0.01, max: 30, step: 0.01},
  {key: 'shortForce', label: '短边向折力', unit: 'N', type: 'number', min: 0.01, max: 30, step: 0.01},
  {key: 'longWhite', label: '长边向发白长度', unit: 'mm', type: 'number', min: 0, max: 40, step: 0.1},
  {key: 'shortWhite', label: '短边向发白长度', unit: 'mm', type: 'number', min: 0, max: 40, step: 0.1},
]

function pair(group: string, batch: string, n: number, longForce: number, shortForce: number, longWhite: number, shortWhite: number, note: string): Item {
  return {id: `${batch}-${n}`, name: `${group} · 第${n}对`, group, note, values: {longForce, shortForce, longWhite, shortWhite}}
}

export const seedRecords: Item[] = [
  pair('松烟灰卡', 'SG', 1, 1.56, 1.95, 0.6, 3.5, '靠短边取双向试条。'),
  pair('松烟灰卡', 'SG', 2, 1.59, 1.98, 0.8, 3.7, '中部取样，短边向有连线状发白。'),
  pair('松烟灰卡', 'SG', 3, 1.54, 1.89, 0.7, 3.4, '同一夹距和折角。'),
  pair('美术白页', 'AW', 1, 1.76, 1.55, 1.1, 0.6, '原纸来自同一刀，含水条件一致。'),
  pair('美术白页', 'AW', 2, 1.73, 1.51, 1.2, 0.5, '折线略有亮痕。'),
  pair('美术白页', 'AW', 3, 1.75, 1.54, 1.2, 0.7, '重复试条来自同一原纸。'),
  pair('山藤棕纸', 'BT', 1, 1.66, 1.73, 1.6, 1.5, '手工纸局部厚薄略异。'),
  pair('山藤棕纸', 'BT', 2, 1.77, 1.59, 1.4, 3.6, '试条取自中部密纹。'),
  pair('山藤棕纸', 'BT', 3, 1.54, 1.79, 1.2, 2.2, '靠原纸另一角偏薄。'),
]
