import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <main className="notfound">
      <div className="panel notfound__card">
        <p className="eyebrow">404 · PAGE NOT FOUND</p>
        <h1 className="notfound__code">404</h1>
        <p className="notfound__text">这个页面不在当前地图上</p>
        <Link className="btn btn--primary" to="/">返回首页</Link>
      </div>
    </main>
  )
}
