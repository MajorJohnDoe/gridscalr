/**
 * Re-exports of the shared pure copy/content helpers used by the takeoff
 * template snapshot and apply model. The implementation lives in
 * `src/model/fieldApplyContent.ts` so the field-set tool apply plan uses the
 * exact same equality and unique-label rules.
 */
export {
  canonicalJson,
  cloneValue,
  sameContent,
  uniqueLabel,
} from "../../../model/fieldApplyContent";
