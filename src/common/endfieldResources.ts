// Shared UI resource entry for the essence and growth calculators.
// Artwork stays in the existing checked-in manifest; no copied image sets.
import { growth } from '../constant/game/hypergryph/endfield/sources.json'
export const growthSource = growth.source
export const officialGrowthReference = growth.officialReference
export * from '../constant/game/hypergryph/endfield'
export {
  growthArt as endfieldArt,
  endfieldRarityColor,
  endfieldPortraitBadge,
} from './overviewAssets'
