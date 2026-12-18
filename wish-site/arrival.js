// Decide the first layout before the browser draws either screen.
{
  const query = new URLSearchParams(location.search);
  const player = query.get('player') || (location.pathname.endsWith('/mp3.html') ? 'mp3' : 'cd');
  document.documentElement.dataset.player = player==='mp3'?'mp3':'cd';
  document.documentElement.dataset.screen =
    query.get('view') === 'wishes' || ['cd','mp3'].includes(query.get('play')) ? 'records' : 'intro';
}
