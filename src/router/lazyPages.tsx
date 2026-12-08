import { lazy } from 'react'

/** 业务页按需加载，降低首页首屏包体积 */
export const Search = lazy(() => import('../pages/Search'))
export const Knowledge = lazy(() => import('../pages/Knowledge'))
export const Projects = lazy(() => import('../pages/Projects'))
export const ProjectDetail = lazy(() => import('../pages/ProjectDetail'))
export const Tenders = lazy(() => import('../pages/Tenders'))
export const TenderDetail = lazy(() => import('../pages/TenderDetail'))
export const TenderEngineering = lazy(() => import('../pages/TenderEngineering'))
export const Engineering = lazy(() => import('../pages/Engineering'))
export const EngineeringDetail = lazy(() => import('../pages/EngineeringDetail'))
export const Documents = lazy(() => import('../pages/Documents'))
export const DocumentDetail = lazy(() => import('../pages/DocumentDetail'))
export const WorkLogs = lazy(() => import('../pages/WorkLogs'))
export const WorkLogDetail = lazy(() => import('../pages/WorkLogDetail'))
export const Approvals = lazy(() => import('../pages/Approvals'))
export const Notices = lazy(() => import('../pages/Notices'))
export const NoticeDetail = lazy(() => import('../pages/NoticeDetail'))
