/** Explicit canonical STOP until a separately reviewed V28 admission lane.
 * Generic review, maintenance, additive-column or other release evidence
 * must never authorize this schema/authorization change. */
const V28_BRANCH='ap24-v28-athlete-delegation';
const V28_PR=1063;
const v28Path=path=>typeof path==='string'&&(
  path.startsWith('apps/ulc-linz/proposals/athlete-module-access-v28/')||
  /^apps\/ulc-linz\/(?:worker|test)\/(?:athlete-module-delegation|athlete-subject-module|athlete-subject-runtime|athlete-shared-module|athlete-youth-runtime|athlete-v28-|v28-)/.test(path)||
  /^tooling\/ulc-linz-v28-/.test(path)
);
export function assertV28NotGenericallyAdmitted({pr,changes}={}) {
  if(pr?.number===V28_PR||pr?.head?.ref===V28_BRANCH||
    (Array.isArray(changes)&&changes.some(c=>v28Path(c?.path)||v28Path(c?.previousPath)||v28Path(c?.previous_filename)))) {
    throw Error('V28 ADMISSION STOP: separately reviewed critical schema, lifecycle, ACL, backup and restore evidence required.');
  }
}
