import {
  createPlan,
  entityFor,
  integer,
  setLevel,
  setStage,
  normalizeTalents,
  type GrowthPlan,
  type GrowthKind,
} from './endfieldGrowth'

export const growthHistoryKey = 'eason-endfield-growth-history-v1'
export const historyLifetime = 90 * 24 * 60 * 60 * 1000
export interface GrowthRecord {
  timestamp: number
  kind: GrowthKind
  plans: GrowthPlan[]
}

// Browser storage may be stale, edited or from an older data snapshot. Rebuild only known fields.
function restorePlan(value: unknown, kind: GrowthKind): GrowthPlan | undefined {
  if (!value || typeof value !== 'object') return
  const data = value as Record<string, unknown>
  if (
    data.kind !== kind ||
    typeof data.id !== 'string' ||
    ![
      data.currentLevel,
      data.targetLevel,
      data.currentStage,
      data.targetStage,
      data.currentEquipmentStage,
    ].every(Number.isSafeInteger) ||
    !Array.isArray(data.skills) ||
    !data.skills.every(
      (row) =>
        row &&
        typeof row.id === 'string' &&
        Number.isSafeInteger(row.from) &&
        Number.isSafeInteger(row.to),
    ) ||
    !Array.isArray(data.ownedNodes) ||
    !Array.isArray(data.targetNodes)
  )
    return
  let plan: GrowthPlan
  try {
    plan = createPlan(kind, data.id)
  } catch {
    return
  }
  const entity = entityFor(plan)
  setLevel(plan, 'current', data.currentLevel)
  setLevel(plan, 'target', data.targetLevel)
  setStage(plan, 'current', data.currentStage)
  setStage(plan, 'target', data.targetStage)
  plan.currentEquipmentStage = integer(
    data.currentEquipmentStage,
    0,
    Math.min(plan.currentStage, entity.equipment.length),
  )
  const skills = data.skills
  plan.skills = entity.skills.map((skill) => {
    const row = skills.find((s) => s.id === skill.id)
    const from = integer(row?.from, 1, 12)
    return { id: skill.id, from, to: integer(row?.to, from, 12) }
  })
  const nodes = (value: unknown, stage: number) =>
    entity.nodes
      .filter((n) => n.stage <= stage && Array.isArray(value) && value.includes(n.id))
      .map((n) => n.id)
  plan.ownedNodes = nodes(data.ownedNodes, plan.currentStage)
  plan.targetNodes = nodes(data.targetNodes, plan.targetStage)
  normalizeTalents(plan)
  if (kind === 'characters') {
    const weapon = restorePlan(data.weapon, 'weapons')
    if (weapon && entityFor(weapon).weaponType === entity.weaponType) plan.weapon = weapon
  }
  // Restored values are authoritative; do not apply a template over manual changes.
  plan.preset =
    typeof data.preset === 'string' &&
    ['basic', 'advancement', 'advanced', 'perfect'].includes(data.preset)
    ? (data.preset as GrowthPlan['preset'])
    : 'custom'
  return plan
}
export function parseGrowthHistory(raw: string | null, now = Date.now()): GrowthRecord[] {
  let rows: unknown
  try {
    rows = JSON.parse(raw ?? '[]')
  } catch {
    return []
  }
  if (!Array.isArray(rows)) return []
  return rows
    .flatMap((row): GrowthRecord[] => {
      if (
        !row ||
        !['characters', 'weapons'].includes(row.kind) ||
        !Number.isFinite(row.timestamp) ||
        row.timestamp > now ||
        now - row.timestamp >= historyLifetime ||
        !Array.isArray(row.plans)
      )
        return []
      const plans: GrowthPlan[] = []
      for (const value of row.plans) {
        const plan = restorePlan(value, row.kind)
        if (plan && !plans.some((p) => p.id === plan.id)) plans.push(plan)
        if (plans.length === 8) break
      }
      return plans.length ? [{ timestamp: row.timestamp, kind: row.kind, plans }] : []
    })
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5)
}
