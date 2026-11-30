const { invoke } = window.__TAURI__.core

const $ = (id) => document.getElementById(id)
const hero = $('hero')
const heroBg = $('hero-bg')
const heroTitle = $('hero-title')
const heroMeta = $('hero-meta')
const heroEmoji = $('hero-emoji')
const heroGroup = $('hero-group')
const cards = $('cards')
const status = $('status')
const dataRoot = $('data-root')
const librarySub = $('library-sub')
const settingsPanel = $('settings-panel')

const state = {
  instances: [],
  selectedId: '',
  info: null
}

function setStatus(message, tone = '') {
  status.textContent = message
  status.className = tone
}

function loaderLabel(type) {
  const labels = {
    vanilla: 'Vanilla',
    fabric: 'Fabric',
    quilt: 'Quilt',
    forge: 'Forge',
    neoforge: 'NeoForge'
  }
  return labels[type] || type
}

function selected() {
  return state.instances.find((instance) => instance.id === state.selectedId)
}

function chip(text, tone = false) {
  const span = document.createElement('span')
  span.className = tone ? 'chip tone' : 'chip'
  span.textContent = text
  return span
}

function paintHero(instance) {
  document.documentElement.style.setProperty('--tone', instance.color || '#8b5cf6')
  heroTitle.textContent = instance.name
  heroMeta.replaceChildren(
    chip(`Minecraft ${instance.mcVersion}`, true),
    chip(`${loaderLabel(instance.loaderType)}${instance.loaderVersion ? ` ${instance.loaderVersion}` : ''}`),
    chip(`${Math.round(instance.ramMb / 1024)} GB RAM`),
    ...(instance.group ? [chip(instance.group)] : [])
  )
  heroGroup.textContent = instance.group || 'GEAR Rust'
  heroEmoji.replaceChildren()
  if (instance.icon) {
    const img = document.createElement('img')
    img.src = instance.icon
    img.alt = ''
    heroEmoji.appendChild(img)
  } else {
    heroEmoji.textContent = instance.emoji || '⚡'
  }
  hero.classList.remove('has-image')
  heroBg.style.backgroundImage = ''
  $('hero-hint').textContent = 'Fondo generado'
}

async function selectInstance(id) {
  const instance = state.instances.find((item) => item.id === id)
  if (!instance) return
  state.selectedId = id
  paintHero(instance)
  for (const card of cards.querySelectorAll('.instance-card')) {
    card.classList.toggle('selected', card.dataset.id === id)
  }
  try {
    const image = await invoke('get_hero_image', { id })
    if (state.selectedId !== id) return
    if (image) {
      heroBg.style.backgroundImage = `url("${image}")`
      hero.classList.add('has-image')
      $('hero-hint').textContent = `Captura de ${instance.name}`
    } else {
      $('hero-hint').textContent = 'Fondo generado · añade capturas al jugar'
    }
  } catch {
    /* sin captura */
  }
}

function instanceCard(instance, index) {
  const card = document.createElement('button')
  card.className = 'instance-card'
  card.dataset.id = instance.id
  card.style.setProperty('--tone', instance.color || '#8b5cf6')
  card.style.animationDelay = `${Math.min(index * 45, 300)}ms`
  card.classList.toggle('selected', instance.id === state.selectedId)

  const art = document.createElement('div')
  art.className = 'card-art'

  const emoji = document.createElement('span')
  emoji.className = 'card-emoji'
  if (instance.icon) {
    const img = document.createElement('img')
    img.src = instance.icon
    img.alt = ''
    emoji.appendChild(img)
  } else {
    emoji.textContent = instance.emoji || '⚡'
  }
  art.appendChild(emoji)

  const body = document.createElement('div')
  body.className = 'card-body'
  const name = document.createElement('span')
  name.className = 'card-name'
  name.textContent = instance.name
  const meta = document.createElement('span')
  meta.className = 'card-meta'
  meta.textContent = `${instance.mcVersion} · ${loaderLabel(instance.loaderType)}${
    instance.loaderVersion ? ` ${instance.loaderVersion}` : ''
  }`
  body.append(name, meta)

  card.append(art, body)
  card.addEventListener('click', () => void selectInstance(instance.id))
  return card
}

function renderCards() {
  cards.replaceChildren()
  if (state.instances.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'empty'
    empty.textContent = 'No hay instancias en config.json. Crea una en GEAR 1.x y recarga.'
    cards.appendChild(empty)
    return
  }
  state.instances.forEach((instance, index) => cards.appendChild(instanceCard(instance, index)))

  const add = document.createElement('button')
  add.className = 'card-add'
  add.innerHTML = '<span>+</span><span>Nueva instancia en GEAR 1.x</span>'
  add.addEventListener('click', () =>
    setStatus('Crea la instancia desde GEAR 1.x; el PoC la leerá al recargar.', 'ok')
  )
  cards.appendChild(add)
}

async function load() {
  setStatus('Leyendo configuración…')
  try {
    const [instances, info] = await Promise.all([invoke('get_instances'), invoke('app_info')])
    state.instances = instances
    state.info = info
    dataRoot.textContent = `Datos: ${info.dataRoot}`
    $('settings-data').textContent = info.dataRoot
    librarySub.textContent = `${instances.length} instancia${instances.length === 1 ? '' : 's'} · mismo config.json que GEAR 1.x`
    if (!instances.some((instance) => instance.id === state.selectedId)) {
      state.selectedId = instances[0]?.id || ''
    }
    renderCards()
    if (state.selectedId) await selectInstance(state.selectedId)
    setStatus('Listo', 'ok')
  } catch (error) {
    cards.replaceChildren()
    const empty = document.createElement('div')
    empty.className = 'empty'
    empty.textContent = String(error)
    cards.appendChild(empty)
    setStatus('Error leyendo la configuración', 'error')
  }
}

async function play() {
  const instance = selected()
  if (!instance) return
  const button = $('hero-play')
  button.disabled = true
  const original = button.innerHTML
  button.textContent = 'Preparando…'
  setStatus(`Preparando ${instance.name} con GEAR 1.x…`)
  try {
    const message = await invoke('launch_instance', { id: instance.id })
    setStatus(message, 'ok')
  } catch (error) {
    setStatus(String(error), 'error')
  } finally {
    button.disabled = false
    button.innerHTML = original
  }
}

$('hero-play').addEventListener('click', () => void play())
$('hero-folder').addEventListener('click', () => {
  const instance = selected()
  if (instance) void invoke('open_folder', { path: instance.folder })
})
$('hero-settings').addEventListener('click', () => settingsPanel.classList.add('open'))
$('settings-close').addEventListener('click', () => settingsPanel.classList.remove('open'))
$('settings-open-data').addEventListener('click', () => {
  if (state.info) void invoke('open_folder', { path: state.info.dataRoot })
})
$('settings-reload').addEventListener('click', () => void load())
$('refresh').addEventListener('click', () => void load())

document.querySelectorAll('.nav-item').forEach((item) => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.nav-item').forEach((other) => other.classList.remove('active'))
    item.classList.add('active')
    const view = item.dataset.view
    if (view === 'settings') {
      settingsPanel.classList.add('open')
    } else {
      settingsPanel.classList.remove('open')
      if (view === 'instances') cards.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      else window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  })
})

$('win-min').addEventListener('click', () => void invoke('window_minimize'))
$('win-max').addEventListener('click', () => void invoke('window_toggle_maximize'))
$('win-close').addEventListener('click', () => void invoke('window_close'))

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') settingsPanel.classList.remove('open')
})

void load()
