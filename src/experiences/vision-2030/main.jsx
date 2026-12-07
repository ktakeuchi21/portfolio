import React, { useState, useLayoutEffect, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { ListVideo, Play, Menu, X } from 'lucide-react'
import { Mark } from './Mark'
import { Footer } from './Footer'
import { Context, Link, acts, Dialog, Paper } from './ui'
import { Overview } from './Overview'
import { Ecosystem, img, imageLabels } from './Ecosystem'
import { vendorText } from './VendorText'
import { Challenges } from './Journey'
import { Opportunities } from './Opportunities'
import { Sources } from './Sources'
import { Picker, Player, usePlayback } from './Player'



const pages = {
  overview: Overview,
  ecosystem: Ecosystem,
  challenges: Challenges,
  opportunities: Opportunities,
  sources: Sources,
}
const landingSection = {
  ecosystem: 'map',
  challenges: 'barriers',
  opportunities: 'map',
  sources: 'evidence',
}
const old = {
  journey: 'ecosystem/journey',
  decisions: 'challenges',
  workflows: 'challenges/cases',
  roadmap: 'opportunities/impact',
  investment: 'opportunities',
}
function read() {
  const raw = location.hash.slice(1),
    k = raw.split('/')[0]
  return Object.hasOwn(pages, k) ? raw : Object.hasOwn(old, k) ? old[k] : 'overview'
}
function App() {
  const [route, setRoute] = useState(read),
    [modal, show] = useState(null),
    [menu, expand] = useState(false)
  const playback = usePlayback(),
    { tour, audio, launch } = playback
  const parts = (tour ? tour.chapter[0] : route).split('/'),
    [page, section] = parts
  const Page = pages[page]
  const showTourList = page === 'overview' && !tour
  const before = useRef(0),
    prev = useRef(''),
    btn = useRef()
  function present(obj) {
    if (obj && tour?.playing) playback.toggle()
    show(obj)
  }
  function reset() {
    show(null)
    expand(false)
    playback.exit()
  }
  function exit() {
    reset()
    requestAnimationFrame(() => window.scrollTo({ top: before.current, behavior: 'instant' }))
  }
  function start(id) {
    before.current = scrollY
    expand(false)
    show(null)
    window.scrollTo({ top: 0, behavior: 'instant' })
    launch(id)
  }
  function go(to) {
    if (location.hash !== '#' + to) history.pushState(null, '', '#' + to)
    reset()
    setRoute(to)
    if (tour || !to.includes('/') || (to === route && !parts[2]))
      window.scrollTo({ top: 0, behavior: 'instant' })
  }
  useEffect(() => {
    const follow = () => {
      reset()
      setRoute(read())
    }
    const escape = (e) => {
      if (e.key === 'Escape' && menu) {
        expand(false)
        btn.current?.focus()
      }
    }
    window.addEventListener('hashchange', follow)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('hashchange', follow)
      window.removeEventListener('keydown', escape)
    }
  }, [menu])
  useLayoutEffect(() => {
    if (tour) return
    const [last, sub] = prev.current.split('/')
    const sameSection = (sub ?? landingSection[last]) === (section ?? landingSection[page])
    const mapGoal = page === 'opportunities' && section === 'map' && parts[2]
    document.title =
      (page === 'overview'
        ? 'How can argenx keep patient support personal as it grows?'
        : acts.find((t) => t[0] === page)[1] + ' · argenx') + ' · Kai Takeuchi'
    if (last !== page) {
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.querySelector('main')?.focus({ preventScroll: true })
    } else if (
      !sameSection &&
      scrollY > 120 &&
      !(['ai', 'scale'].includes(section) && sub === 'portfolio')
    )
      window.scrollTo({ top: 0, behavior: 'instant' })
    if (mapGoal && (last !== page || !sameSection)) {
      document
        .querySelector('.portfolio-map')
        ?.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    const sel =
      page === 'ecosystem' && section === 'map'
        ? '.inspector'
        : page === 'challenges' && section === 'barriers'
          ? '.risk-detail'
          : page === 'opportunities' && section === 'priorities'
            ? '.priority-case'
            : page === 'opportunities' && section === 'map'
              ? '.goal-story'
              : section === 'assets' || section === 'technology'
                ? '.entry'
                : section === 'cases'
                  ? '.example'
                  : section === 'portfolio'
                    ? '.opportunity'
                    : section === 'scale'
                      ? '.reusePanel'
                      : undefined
    if (
      sel &&
      last === page &&
      sameSection &&
      parts[2] &&
      !(page === 'ecosystem' && section === 'map' && parts[2] === 'technology' && !parts[3]) &&
      innerWidth < 851 &&
      prev.current !== route
    ) {
      const target = document.querySelector(sel)
      if (target && target.getBoundingClientRect().top > innerHeight * 0.68)
        target.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
    prev.current = route
  }, [route, !!tour])
  return (
    <Context.Provider value={{ ...playback, exit, start, go, show: present }}>
      <a
        href="#main"
        className="skip"
        onClick={(e) => {
          e.preventDefault()
          document.querySelector('main').focus()
        }}
      >
        Skip to content
      </a>
      <header className="mast">
        <div className="wrap">
          <Link className="brand" to="overview">
            <Mark />
            Kai Takeuchi
          </Link>
          <nav id="mainnav" className={menu ? 'open' : ''} aria-label="Case study">
            {acts.map(([p, title]) => (
              <Link key={p} to={p} aria-current={page === p ? 'page' : undefined}>
                {title}
              </Link>
            ))}
          </nav>
          <button
            className={showTourList ? 'tourstart tour-list' : 'tourstart'}
            aria-haspopup={tour ? undefined : 'dialog'}
            onClick={() => {
              expand(false)
              if (tour) exit()
              else show({ tours: true })
            }}
          >
            {tour ? <X /> : showTourList ? <ListVideo /> : <Play fill="currentColor" />}
            {tour ? 'Exit tour' : showTourList ? 'All tours' : 'Play tour'}
          </button>
          <button
            ref={btn}
            aria-controls="mainnav"
            className="menu icon"
            aria-expanded={menu}
            aria-label={menu ? 'Close menu' : 'Open menu'}
            onClick={() => expand(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      {menu && <div aria-hidden="true" className="veil" onClick={() => expand(false)} />}
      <main
        key={page + (tour ? '-tour' : '')}
        tabIndex={-1}
        id="main"
        data-overview={
          tour?.id === 0 || (tour?.id === 1 && tour.i === 3) ? tour.chapter[1] : undefined
        }
        className={'wrap ' + page + (tour ? ' guided' : '')}
      >
        <Page parts={parts} />
      </main>
      {!document.documentElement.dataset.portfolioTheme && <Footer />}
      {modal && (
        <Dialog
          title={modal.tours ? 'Choose a tour' : modal.image ? modal.title : 'Source note'}
          wide={!!modal.image}
        >
          {modal.tours ? (
            <Picker />
          ) : modal.image ? (
            <figure className="enlarge">
              <img src={img(modal.image)} alt={imageLabels[modal.image]} />
              <figcaption>{imageLabels[modal.image]}</figcaption>
            </figure>
          ) : (
            <Paper id={modal.ref} label={page === 'ecosystem' ? vendorText : undefined} />
          )}
        </Dialog>
      )}
      <audio ref={audio} preload="none" />
      {tour && <Player />}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
