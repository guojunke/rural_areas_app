import { Suspense, type ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import Home from '../pages/Home'
import Login from '../pages/Login'
import NotFound from '../pages/NotFound'
import PageFallback from './PageFallback'
import {
  Search, Knowledge, Projects, ProjectDetail, Tenders, TenderDetail,
  Engineering, EngineeringDetail, Documents, DocumentDetail,
} from './lazyPages'

function withSuspense(element: ReactNode) {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>
}

/** 应用路由表。业务页面按 `{ path, element }` 形式追加。 */
export const routes: RouteObject[] = [
  { path: '/', element: <Home /> },
  { path: '/search', element: withSuspense(<Search />) },
  { path: '/knowledge', element: withSuspense(<Knowledge />) },
  { path: '/projects', element: withSuspense(<Projects />) },
  { path: '/projects/:id', element: withSuspense(<ProjectDetail />) },
  { path: '/tenders', element: withSuspense(<Tenders />) },
  { path: '/tenders/:id', element: withSuspense(<TenderDetail />) },
  { path: '/engineering', element: withSuspense(<Engineering />) },
  { path: '/engineering/:id', element: withSuspense(<EngineeringDetail />) },
  { path: '/policies', element: withSuspense(<Documents kind="policy" />) },
  { path: '/standards', element: withSuspense(<Documents kind="standard" />) },
  { path: '/documents/:id', element: withSuspense(<DocumentDetail />) },
  { path: '/login', element: <Login /> },
  { path: '*', element: <NotFound /> },
]

export const router = createBrowserRouter(routes)
