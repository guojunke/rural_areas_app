import { Suspense, type ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import Home from '../pages/Home'
import Login from '../pages/Login'
import NotFound from '../pages/NotFound'
import PageFallback from './PageFallback'
import RequireAuth from './RequireAuth'
import RouteError from './RouteError'
import ScrollToTop from './ScrollToTop'
import CatalogProvider from '../context/CatalogProvider'
import {
  Search, Knowledge, Projects, ProjectDetail,   Tenders, TenderDetail, TenderEngineering,
  Engineering, EngineeringDetail, Documents, DocumentDetail, WorkLogs, WorkLogDetail, Approvals, Notices, NoticeDetail,
} from './lazyPages'

function withSuspense(element: ReactNode) {
  return <Suspense fallback={<PageFallback />}>{element}</Suspense>
}

/** 应用路由表。登录页之外全部由 RequireAuth 守卫，未登录统一跳登录页。 */
export const routes: RouteObject[] = [
  {
    path: '/login',
    element: <ScrollToTop><Login /></ScrollToTop>,
    errorElement: <RouteError />,
  },
  {
    errorElement: <RouteError />,
    element: <ScrollToTop><CatalogProvider><RequireAuth /></CatalogProvider></ScrollToTop>,
    children: [
      { path: '/', element: <Home /> },
      { path: '/search', element: withSuspense(<Search />) },
      { path: '/knowledge', element: withSuspense(<Knowledge />) },
      { path: '/projects', element: withSuspense(<Projects />) },
      { path: '/projects/:id', element: withSuspense(<ProjectDetail />) },
      { path: '/tenders', element: withSuspense(<Tenders />) },
      { path: '/tenders/:id', element: withSuspense(<TenderDetail />) },
      { path: '/tenders/:id/engineering', element: withSuspense(<TenderEngineering />) },
      { path: '/engineering', element: withSuspense(<Engineering />) },
      { path: '/engineering/:id', element: withSuspense(<EngineeringDetail />) },
      { path: '/policies', element: withSuspense(<Documents kind="policy" />) },
      { path: '/standards', element: withSuspense(<Documents kind="standard" />) },
      { path: '/documents/:id', element: withSuspense(<DocumentDetail />) },
      { path: '/work-logs/construction', element: withSuspense(<WorkLogs key="construction" kind="construction" />) },
      { path: '/work-logs/supervision', element: withSuspense(<WorkLogs key="supervision" kind="supervision" />) },
      { path: '/work-logs/detail/:kind/:id', element: withSuspense(<WorkLogDetail />) },
      { path: '/approvals', element: withSuspense(<Approvals />) },
      { path: '/notices', element: withSuspense(<Notices />) },
      { path: '/notices/detail/:id', element: withSuspense(<NoticeDetail />) },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const router = createBrowserRouter(routes)
