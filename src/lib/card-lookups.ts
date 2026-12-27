import { afterPictures } from "@/lib/image-cache/download";
import { turns } from "@/lib/turns";

const inTurn = turns(3);

/** For what the cards look up about their title beside the picture (ratings): a page of
 *  them wants dozens of answers at once. Theirs is the line when the pictures on the
 *  screen are there. Returns a way to take it back. */
export function lookUpInTurn(run: () => void): () => void {
  let forget = () => {};
  const leave = afterPictures(() => (forget = inTurn(run)));
  return () => {
    leave();
    forget();
  };
}
