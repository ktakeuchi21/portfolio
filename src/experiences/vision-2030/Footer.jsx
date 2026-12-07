import { ArrowUpRight } from 'lucide-react'
import React from 'react'
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div>
          <a className="footer-name" href="https://kaitakeuchi.com/">
            Kai Takeuchi
          </a>
        </div>
        <nav aria-label="Case study and portfolio">
          <a href="#sources/method">Scope and method</a>
          <a href="https://kaitakeuchi.com/projects/">All projects</a>
        </nav>
        <nav aria-label="Connect">
          <a href="https://www.linkedin.com/in/kai-takeuchi/" target="_blank" rel="noreferrer">
            LinkedIn <ArrowUpRight />
          </a>
          <a href="https://github.com/ktakeuchi21" target="_blank" rel="noreferrer">
            GitHub <ArrowUpRight />
          </a>
        </nav>
      </div>
      <div className="footer-meta">© {new Date().getFullYear()} Kai Takeuchi</div>
    </footer>
  )
}
