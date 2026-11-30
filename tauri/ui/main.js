const { invoke } = window.__TAURI__.core

const grid = document.getElementById('grid')
const count = document.getElementById('instance-count')
const metric = document.getElementById('metric-instances')
const dataRoot = document.getElementById('data-root')
const status = document.getElementById('status')
const refresh = document.getElementById('refresh')

function setStatus(message, tone = '') {
  status.textContent = message
  status.className = tone
}

function labelLoader(type) {
  const labels = {
    vanilla: 'Vanilla',
    fabric: 'Fabric',
    quilt: 'Quilt',
    forge: 'Forge',
    neoforge: 'NeoForge'
  }
  return labels[type] || type
}

function card(instance) {
  const article = document.createElement('article')
  article.className = 'card'
  article.style.borderColor = `${instance.color}33`

  const head = document.createElement('div')
  head.className = 'card-head'

  const emoji = document.createElement('div')
  emoji.className = 'emoji'
  if (instance.icon) {
    const img = document.createElement('img')
    img.src = instance.icon
    img.alt = ''
    emoji.appendChild(img)
  } else {
    emoji.textContent = instance.emoji
  }

  const info = document.createElement('div')
  info.style.minWidth = '0'
  const title = document.createElement('h3')
  title.textContent = instance.name
  const meta = document.createElement('div')
  meta.className = 'meta'
  meta.textContent = `Minecraft ${instance.mcVersion} · ${Math.round(instance.ramMb / 1024)} GB`
  info.append(title, meta)
  head.append(emoji, info)

  const chips = document.createElement('div')
  chips.className = 'chips'
  const loader = document.createElement('span')
  loader.className = 'chip'
  loader.textContent = `${labelLoader(instance.loaderType)}${
    instance.loaderVersion ? ` ${instance.loaderVersion}` : ''
  }`
  chips.appendChild(loader)
  if (instance.group) {
    const group = document.createElement('span')
    group.className = 'chip'
    group.textContent = instance.group
    chips.appendChild(group)
  }

  const actions = document.createElement('div')
  actions.className = 'actions'
  const play = document.createElement('button')
  play.className = 'btn btn-play'
  play.textContent = 'Jugar'
  play.addEventListener('click', async () => {
    play.disabled = true
    play.textContent = 'Preparando…'
    setStatus(`Preparando ${instance.name} con GEAR 1.x…`)
    try {
      const message = await invoke('launch_instance', { id: instance.id })
      setStatus(message, 'ok')
    } catch (error) {
      setStatus(String(error), 'error')
    } finally {
      play.disabled = false
      play.textContent = 'Jugar'
    }
  })

  const folder = document.createElement('button')
  folder.className = 'btn'
  folder.textContent = 'Carpeta'
  folder.addEventListener('click', () => {
    void invoke('open_folder', { path: instance.folder })
  })

  actions.append(play, folder)
  article.append(head, chips, actions)
  return article
}

async function load() {
  setStatus('Leyendo configuración…')
  try {
    const [instances, info] = await Promise.all([invoke('get_instances'), invoke('app_info')])
    grid.replaceChildren()
    count.textContent = `${instances.length} instancias`
    metric.textContent = String(instances.length)
    dataRoot.textContent = `Datos: ${info.dataRoot}`
    if (instances.length === 0) {
      const empty = document.createElement('div')
      empty.className = 'empty'
      empty.textContent = 'No hay instancias en config.json. Crea una en GEAR 1.x y recarga.'
      grid.appendChild(empty)
    } else {
      for (const instance of instances) grid.appendChild(card(instance))
    }
    setStatus('Listo', 'ok')
  } catch (error) {
    grid.innerHTML = ''
    const empty = document.createElement('div')
    empty.className = 'empty'
    empty.textContent = String(error)
    grid.appendChild(empty)
    setStatus('Error leyendo la configuración', 'error')
  }
}

refresh.addEventListener('click', () => void load())
void load()
