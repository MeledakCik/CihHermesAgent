const { ipcRenderer } = require('electron')
window.addEventListener('DOMContentLoaded', () => {
  const address = document.getElementById('address')
  function paint(state) {
    if (document.activeElement !== address) address.value = state.address
    document.getElementById('back').disabled = !state.back
    document.getElementById('forward').disabled = !state.forward
    document.getElementById('reload').disabled = state.loading || !state.address
    document.getElementById('project').textContent = state.project
    document.getElementById('caption').textContent = state.address ? state.title : ''
    document.getElementById('busy').hidden = !state.loading
    document.title = 'Browser kerja · ' + state.project
  }
  async function control(action, value) {
    address.setCustomValidity('')
    try { paint(await ipcRenderer.invoke('work-browser:control', action, value)) }
    catch { address.setCustomValidity('Alamat belum bisa dibuka. Periksa alamat HTTPS dan koneksi Anda.'); address.reportValidity() }
  }
  document.querySelector('form').onsubmit = event => { event.preventDefault(); address.blur(); void control('go', address.value) }
  address.oninput = () => address.setCustomValidity('')
  for (const action of ['back','forward','reload','chat']) document.getElementById(action).onclick = () => void control(action)
  ipcRenderer.on('work-browser:state', (_, state) => paint(state))
  void control('state').then(() => { if (!address.value) address.focus() })
})
