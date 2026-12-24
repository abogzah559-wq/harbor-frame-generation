/** Runs in the page: puts any screen on top, the way the app itself does. */
export function showFrame(frame) {
  const box = document.getElementById("root");
  let start = box[Object.keys(box).find((k) => k.startsWith("__reactContainer$"))];
  start = start.stateNode.current ?? start;
  const todo = [start];
  while (todo.length) {
    const f = todo.pop();
    for (let h = f.tag === 0 || f.tag === 15 || f.tag === 11 ? f.memoizedState : null; h && typeof h === "object"; h = h.next)
      if (Array.isArray(h.memoizedState) && /^(home|kids)$/.test(h.memoizedState[0]?.kind) && h.queue?.dispatch) return h.queue.dispatch(frame.kind === "home" ? [frame] : [{ kind: "home" }, frame]), true;
    if (f.sibling) todo.push(f.sibling);
    if (f.child) todo.push(f.child);
  }
  return false;
}
