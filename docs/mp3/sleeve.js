// Keep the bundled art ready for wishes with no cover or an unreadable upload.
export function createSleeve(refresh) {
  let fallback, custom, pending;
  const rabbit=new Image();
  rabbit.onload=()=>{ fallback=rabbit; if (!custom) refresh(); };
  rabbit.src=new URL('./red-rabbit.jpg?v=1cbe46bda30a',import.meta.url).href;

  function select(src) {
    pending=custom=undefined;
    if (!src?.startsWith('data:image/')) return;
    const image=new Image();
    pending=image;
    image.onload=()=>{
      if (pending!==image) return;
      custom=image;
      refresh();
    };
    image.src=src;
  }
  return {select, get image(){return custom||fallback;}};
}
