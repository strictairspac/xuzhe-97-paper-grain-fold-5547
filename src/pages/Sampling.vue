<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import {
  arrangementIssues, batchAllocatedPairs, batchBlockNames, batchCuttable, batchNeedsSupplement,
  batchReady, batchSupplement, batchTestedPairs, blockStocks, deadline, edgeBasis, handoffGate, mixingLimit,
  samplingBoard, supplementTime, targetPairs, totalRemaining,
} from '../domain/sampling'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const batch = ref(app.state.plans[0]?.batch ?? '')
const pairs = ref(3)
const flipped = ref(false)
const preferred = ref('')
const error = ref('')
const message = ref('')

const editable = computed(() => app.state.role !== 'reader')
const reviewer = computed(() => app.state.role === 'reviewer')
const stocks = computed(() => blockStocks(app.state))
const board = computed(() => samplingBoard(app.state))
const remaining = computed(() => totalRemaining(app.state))
const planRows = computed(() => app.state.plans.map(plan => {
  const tested = batchTestedPairs(app.state, plan.batch)
  const allocated = batchAllocatedPairs(app.state, plan.batch)
  const blocks = batchBlockNames(app.state, plan.batch)
  const supplement = batchSupplement(app.state, plan.batch)
  const rows = app.state.allocations.filter(row => row.batch === plan.batch)
  return {
    ...plan,
    tested,
    allocated,
    blocks,
    rows,
    issue: arrangementIssues(app.state, plan.batch),
    needsSupplement: batchNeedsSupplement(app.state, plan.batch),
    supplement,
    cuttable: batchCuttable(app.state, plan.batch),
    gate: handoffGate(app.state, plan.batch),
    ready: batchReady(app.state, plan.batch),
  }
}))

function submit() {
  error.value = ''
  message.value = ''
  const outcome = workspace.arrange({ batch: batch.value, pairs: Number(pairs.value), flipped: flipped.value, preferredBlock: preferred.value || undefined })
  if (outcome) {
    error.value = outcome
  } else {
    message.value = `已为 ${batch.value} 分料 ${pairs.value} 对，剩余可用 ${totalRemaining(app.state)} 对。`
  }
}
function record(rowId: string, event: Event) {
  error.value = workspace.testPairs(rowId, Number((event.target as HTMLInputElement).value)) || ''
}
function supplement(batchName: string) {
  error.value = workspace.markSupplementDone(batchName) || ''
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="按原纸长边与剩余对数分料，排定取样；可裁名单只接收排定且测满三对的纸批。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>分料取样</h2>
        <p>七块同批料共 <strong>{{ stocks.reduce((sum, block) => sum + block.pairs, 0) }}</strong> 对，已分 <strong>{{ stocks.reduce((sum, block) => sum + Math.max(0, block.used), 0) }}</strong> 对，可用 <strong data-testid="remaining">{{ remaining }}</strong> 对。截止 {{ deadline }} 前每批须测满 {{ targetPairs }} 对，混用超过 {{ mixingLimit }} 块料者补测排到 {{ supplementTime }}。</p>
        <label class="field"><span>纸批</span><select v-model="batch">
          <option v-for="plan in app.state.plans" :key="plan.batch">{{ plan.batch }}</option>
        </select></label>
        <label class="field"><span>分料对数</span><input v-model.number="pairs" type="number" min="1" step="1" /></label>
        <label class="field"><span>优先取料</span><select v-model="preferred"><option value="">按长边与剩余对数自动排</option>
          <option v-for="block in stocks" :key="block.id" :value="block.id" :disabled="block.remaining <= 0">
            {{ block.name }} · 长边 {{ block.longEdge }} · 余 {{ Math.max(0, block.remaining) }} 对
          </option></select></label>
        <label class="field"><span>翻转取样</span><select v-model="flipped"><option :value="false">否，折线沿原纸长边</option><option :value="true">是，折线沿原纸短边</option></select></label>
        <p v-if="flipped" class="muted">翻转后短边仍按原纸短边认，折向依据来自所选料块。</p>
        <div class="actions"><AppButton primary type="submit" :disabled="!editable">排入取样安排</AppButton></div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        <p v-if="message" class="feedback" role="status">{{ message }}</p>
      </form>

      <section class="panel">
        <h2>取样安排 · 按原纸长边与剩余对数</h2>
        <div class="table-scroll"><table aria-label="取样料块与分料">
          <thead><tr><th scope="col">料块</th><th scope="col">长边</th><th scope="col">短边</th><th scope="col">可用</th><th scope="col">已分</th><th scope="col">剩余</th><th scope="col">分给</th></tr></thead>
          <tbody>
            <tr v-for="row in board" :key="row.block.id" :data-remaining="row.block.remaining">
              <th scope="row">{{ row.block.name }}</th>
              <td>{{ row.block.longEdge }} mm</td><td>{{ row.block.shortEdge }} mm</td>
              <td>{{ row.block.pairs }}</td><td>{{ row.block.used }}</td><td>{{ Math.max(0, row.block.remaining) }}</td>
              <td>
                <span v-for="entry in row.rows" :key="entry.allocation.id" class="alloc-chip">
                  {{ entry.allocation.batch }} {{ entry.allocation.flipped ? '翻转' : '正向' }} {{ entry.allocation.pairs }} 对
                </span>
                <small v-if="!row.rows.length">未分</small>
              </td>
            </tr>
          </tbody>
        </table></div>
        <small>同批纸余料可互相调拨；翻转料块单独标注折向依据。</small>
      </section>
    </div>

    <section class="panel" style="margin-top:20px">
      <h2>纸批进度与可裁名单</h2>
      <div class="table-scroll"><table aria-label="纸批取样进度">
        <thead><tr><th scope="col">纸批</th><th scope="col">分料</th><th scope="col">已测</th><th scope="col">料块</th><th scope="col">折向依据</th><th scope="col">补测</th><th scope="col">取样安排</th><th scope="col">可裁</th><th scope="col">交接</th></tr></thead>
        <tbody>
          <tr v-for="row in planRows" :key="row.batch">
            <th scope="row">{{ row.batch }}</th>
            <td>{{ row.allocated }} 对</td>
            <td :data-tested="row.tested">{{ row.tested }} / {{ targetPairs }} 对</td>
            <td>{{ row.blocks.length ? row.blocks.join('、') : '—' }}</td>
            <td>
              <span v-for="entry in row.rows" :key="entry.id" class="basis">
                {{ edgeBasis(blockStocks(app.state).find(b => b.id === entry.blockId)!, entry.flipped).foldAlong }}（{{ entry.flipped ? '翻转' : '正向' }}·{{ entry.blockId }}）
              </span>
              <small v-if="!row.rows.length">—</small>
            </td>
            <td>
              <StatusPill v-if="row.needsSupplement" :tone="row.supplement?.done ? 'good' : 'warn'">
                {{ row.supplement?.done ? '补测已完成' : `补测 ${row.supplement?.at ?? supplementTime}` }}
              </StatusPill>
              <small v-else>无需补测</small>
            </td>
            <td>
              <StatusPill v-if="row.issue.length" tone="warn">{{ row.issue.join('；') }}</StatusPill>
              <StatusPill v-else tone="good">已排定</StatusPill>
            </td>
            <td><StatusPill :tone="row.cuttable ? 'good' : 'neutral'">{{ row.cuttable ? '可裁' : '未入名单' }}</StatusPill></td>
            <td>
              <StatusPill :tone="row.gate ? 'warn' : 'good'">{{ row.gate ? '拒绝' : '可交接' }}</StatusPill>
              <small v-if="row.gate">{{ row.gate }}</small>
            </td>
          </tr>
        </tbody>
      </table></div>
    </section>

    <section v-if="app.state.queue.length" class="panel" style="margin-top:20px">
      <div class="actions"><h2>容量不足排队</h2><AppButton :disabled="!editable" @click="error = workspace.drainQueue() || ''">重试排队</AppButton></div>
      <ul class="findings"><li v-for="row in app.state.queue" :key="row.id">
        <div><h3>{{ row.batch }} · {{ row.pairs }} 对</h3><p>{{ row.reason }} · {{ rowTime(row.at) }}</p></div>
        <StatusPill tone="warn">{{ row.flipped ? '翻转' : '正向' }}</StatusPill>
      </li></ul>
    </section>

    <section class="panel" style="margin-top:20px">
      <div class="actions"><h2>补测与作废</h2></div>
      <ul class="findings"><li v-for="row in planRows.filter(r => r.needsSupplement)" :key="'sup-' + row.batch">
        <div><h3>{{ row.batch }}</h3><p>混用 {{ row.blocks.length }} 块料（超过 {{ mixingLimit }}），补测排 {{ row.supplement?.at ?? supplementTime }}。</p></div>
        <AppButton v-if="!row.supplement?.done" :disabled="!editable" @click="supplement(row.batch)">标记补测完成</AppButton>
        <StatusPill v-else tone="good">已完成</StatusPill>
      </li></ul>
      <p v-if="!planRows.some(r => r.needsSupplement)" class="muted">当前没有需要补测的纸批。</p>
      <ul class="findings"><li v-for="row in planRows" :key="'void-' + row.batch">
        <div><h3>{{ row.batch }} · 取样安排</h3><p>{{ row.issue.length ? row.issue.join('；') : '安排有效，可继续取样。' }}</p></div>
        <AppButton v-if="!app.state.invalidBatches.includes(row.batch)" :disabled="!reviewer" @click="error = workspace.voidArrangement(row.batch) || ''">作废安排</AppButton>
        <AppButton v-else :disabled="!reviewer" @click="error = workspace.restoreArrangement(row.batch) || ''">恢复安排</AppButton>
      </li></ul>
      <p v-if="!reviewer" class="muted">作废或恢复取样安排需切换到复核员。</p>
    </section>

    <section class="panel" style="margin-top:20px">
      <h2>逐条分料与已测对数</h2>
      <div class="table-scroll"><table aria-label="分料明细">
        <thead><tr><th scope="col">纸批</th><th scope="col">料块</th><th scope="col">分得</th><th scope="col">已测</th><th scope="col">折向依据</th><th scope="col">操作</th></tr></thead>
        <tbody><tr v-for="entry in app.state.allocations" :key="entry.id">
          <th scope="row">{{ entry.batch }}</th>
          <td>{{ blockStocks(app.state).find(b => b.id === entry.blockId)?.name ?? entry.blockId }}</td>
          <td>{{ entry.pairs }} 对</td>
          <td><input type="number" min="0" :max="entry.pairs" :value="entry.tested" :disabled="!editable" style="min-height:31px;width:90px" @change="record(entry.id, $event)" /></td>
          <td>{{ edgeBasis(blockStocks(app.state).find(b => b.id === entry.blockId)!, entry.flipped).note }}</td>
          <td><AppButton class="small-button" :disabled="!editable" @click="error = workspace.removeAllocation(entry.id) || ''">撤下</AppButton></td>
        </tr></tbody>
      </table></div>
    </section>
  </main>
</template>

<style scoped>
.alloc-chip { display: inline-block; margin: 2px 4px 2px 0; padding: 2px 7px; border: 1px solid var(--line); background: var(--bg); font-size: 12px; white-space: nowrap; }
.basis { display: inline-block; margin: 2px 4px 2px 0; font-size: 12px; }
</style>
