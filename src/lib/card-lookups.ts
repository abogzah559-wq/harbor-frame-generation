import { afterPictures } from "@/lib/image-cache/download";
import { whenCalm } from "@/lib/calm";
import { turns } from "@/lib/turns";

const inTurn = turns(3);

/** For what the cards look up about their title beside the picture (ratings): a page of
 *  them wants dozens of answers at once. Theirs is the line when the pictures on the
 *  screen are there, and nobody looks at them while they rush past. Returns a way to take
 *  it back. */
export function lookUpInTurn(run: () => void): () => void {
  const back: Array<() => void> = [];
  back.push(afterPictures(() => back.push(whenCalm(() => back.push(inTurn(run))))));
  return () => back.forEach((take) => take());
}
