let savedTheme
try { savedTheme = localStorage.getItem('3h-theme') } catch {}
document.documentElement.classList.toggle('dark', savedTheme ? savedTheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
document.documentElement.classList.add('js')
// Only shortcuts delivered to the page can be cancelled.
for (const type of ['contextmenu', 'selectstart']) {
  document.addEventListener(type, event => {
    if (!event.target.closest?.('input, textarea, [contenteditable=true]')) event.preventDefault()
  })
}
document.addEventListener('keydown', event => {
  const inspector = (event.ctrlKey && event.shiftKey) || (event.metaKey && event.altKey)
  const panel = ['KeyI', 'KeyJ', 'KeyC', 'KeyK'].includes(event.code)
  if (event.key === 'F12' || (inspector && panel)) event.preventDefault()
})

document.addEventListener('DOMContentLoaded', () => {
  const menu = document.querySelector('#menu')
  const links = document.querySelector('#links')
  function toggle(open) {
    menu.setAttribute('aria-expanded', String(open))
    menu.textContent = open ? 'Закрыть' : 'Меню'
  }
  menu.onclick = () => toggle(menu.getAttribute('aria-expanded') !== 'true')
  links.onclick = () => toggle(false)
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      toggle(false)
      menu.focus()
    }
  })
  matchMedia('(max-width:820px)').addEventListener('change', () => toggle(false))

  const root = document.documentElement
  const theme = document.querySelector('#theme')
  const dialog = document.querySelector('dialog')
  const input = dialog.querySelector('input')
  const results = document.querySelector('#results')
  const find = document.querySelector('#find')
  const copy = document.querySelector('#copy')
  const feedback = document.querySelector('#feedback')
  const sections = [...links.querySelectorAll('a')]
  const system = matchMedia('(prefers-color-scheme: dark)')
  function updateTheme() {
    theme.setAttribute('aria-label', root.classList.contains('dark') ? 'Включить светлую тему' : 'Включить тёмную тему')
  }
  updateTheme()
  system.onchange = () => {
    if (!savedTheme) {
      root.classList.toggle('dark',system.matches)
      updateTheme()
    }
  }
  theme.onclick = () => {
    savedTheme = root.classList.toggle('dark') ? 'dark' : 'light'
    try { localStorage.setItem('3h-theme',savedTheme) } catch {}
    updateTheme()
  }
  function currentSection() {
    const bottom = window.innerHeight + scrollY >= document.documentElement.scrollHeight - 2
    const target = sections.find(link => link.hash === location.hash)
    const anchored = target && document.querySelector(target.hash).getBoundingClientRect().top >= 107
    const active = bottom ? (anchored ? target : sections.at(-1)) : sections.filter(link =>
      document.querySelector(link.hash).getBoundingClientRect().top <= 130).at(-1) || sections[0]
    for (const link of sections) {
      if (link === active) link.setAttribute('aria-current','location')
      else link.removeAttribute('aria-current')
    }
  }
  window.addEventListener('scroll',currentSection,{passive:true})
  window.addEventListener('hashchange',currentSection)
  window.addEventListener('resize',currentSection)
  document.addEventListener('toggle',currentSection,true)
  currentSection()
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) toggle(false)
  })
  document.addEventListener('focusin', event => {
    if (!event.target.closest('header')) toggle(false)
  })
  let clearFeedback
  copy.onclick = async () => {
    const handle = document.querySelector('#contact a').textContent.trim()
    try {
      await navigator.clipboard.writeText(handle)
      feedback.textContent = 'Адрес скопирован'
    } catch {
      feedback.textContent = 'Не удалось скопировать. Адрес ' + handle
    }
    clearTimeout(clearFeedback)
    clearFeedback = setTimeout(() => { feedback.textContent = '' },4000)
  }

  function reveal(id) {
    const item = document.getElementById(id)
    item.open = true
    item.scrollIntoView({block:'start'})
    item.querySelector('summary').focus({preventScroll:true})
  }
  const commands = [
    ...sections.map(link => [link.textContent, () => link.click()]),
    ['Мой стек · Python, API и базы данных', () => reveal('stack')],
    ['Отчёт о заявках · демо бота', () => reveal('report')],
    ['Личный сайт · GitHub', () => reveal('site')],
    ['Написать в Telegram', () => document.querySelector('#contact a').click()],
    ['Сменить тему', () => theme.click()]
  ]
  const normalize = value => value.toLowerCase().replaceAll('ё','е').trim()
  function filter() {
    results.replaceChildren()
    const words = normalize(input.value).split(/\s+/)
    for (const [label, action] of commands) {
      if (!words.every(word => normalize(label).includes(word))) continue
      const button = document.createElement('button')
      button.textContent = label
      button.onclick = () => {
        dialog.close()
        action()
      }
      results.append(button)
    }
    document.querySelector('#empty').hidden = !!results.childElementCount
  }
  function openSearch() {
    toggle(false)
    input.value = ''
    filter()
    dialog.showModal()
    input.focus()
  }
  if (!/Mac|iPhone|iPad/.test(navigator.platform)) find.querySelector('kbd').textContent = 'Ctrl K'
  find.onclick = openSearch
  input.oninput = filter
  document.querySelector('#close').onclick = () => dialog.close()
  dialog.onclick = event => {
    const rect = dialog.getBoundingClientRect()
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close()
  }
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.code === 'KeyK') {
      event.preventDefault()
      if (!event.repeat) dialog.open ? dialog.close() : openSearch()
    }
  })
  dialog.onkeydown = event => {
    if (event.key === 'Escape') {
      event.preventDefault()
      dialog.close()
      return
    }
    if (event.key === 'Enter' && event.target === input && !event.isComposing) {
      // Avoid a second activation after focus moves to the matching summary.
      event.preventDefault()
      results.firstElementChild?.click()
      return
    }
    if (!['ArrowUp','ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const items = [input,...results.children]
    const i = items.indexOf(document.activeElement)
    items[(i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus()
  }

  const week = [8,16,12,24,18,21,29]
  const reports = {
    week,
    month: [...week,21,16,19,14,23,22,27,20,18,15,14,16,21,20,25,23,17,21,26,28,22,24,27]
  }
  const period = document.querySelector('#period')
  const plot = document.querySelector('#plot')
  const total = document.querySelector('#total')
  const summary = document.querySelector('#summary')
  function show(values) {
    const valid = Array.isArray(values) && values.every(v => Number.isInteger(v) && v >= 0)
    plot.hidden = !valid || !values.length
    if (plot.hidden) {
      total.textContent = '—'
      summary.textContent = valid ? 'Нет заявок' : 'Ошибка данных'
      return
    }
    const count = values.length
    total.textContent = values.reduce((sum, n) => sum + n, 0)
    summary.textContent = 'за ' + count + ' дней'
    const scale = 120 / Math.max(30, ...values)
    const points = values.map((n,i) => [Math.round(5 + i*410/(count-1)), 130-n*scale])
    plot.querySelector('polyline').setAttribute('points', points.join(' '))
    plot.querySelector('circle').setAttribute('cy', points.at(-1)[1])
    plot.querySelector('svg').setAttribute('aria-label', 'Заявки по дням с 1 по ' + count + ' июня — ' + values.join(', '))
    const dates = plot.querySelectorAll('#dates span')
    dates[1].textContent = Math.ceil(count/2) + ' июн'
    dates[2].textContent = count + ' июн'
  }
  for (const button of period.children) {
    button.onclick = () => {
      for (const choice of period.children) choice.setAttribute('aria-pressed', String(choice === button))
      show(reports[button.dataset.range])
    }
  }
  period.hidden = false

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('appear')
          observer.unobserve(entry.target)
        }
      }
    })
    document.querySelectorAll('section + section').forEach(el => observer.observe(el))
  }
})
