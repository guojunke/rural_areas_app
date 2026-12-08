/**
 * 首页实时数据加载。
 *
 * 只有「真实登录且持有 JWT」时才请求后端；演示登录（无 token）直接使用本机
 * 演示数据，避免业务接口 401 触发全局跳登录，把用户卡在登录页。
 * 任一接口失败只让对应模块回落演示数据，不影响其它模块，也不会卸载整页。
 */
import { useEffect, useState } from 'react'
import type { MediaItem } from '../components/media'
import { useAuth } from '../context/auth-context'
import {
  fetchCarouselMedia,
  fetchEngineeringPositions,
  fetchOverallProgress,
  type TypeProgress,
} from '../services/homeApi'
import { readToken } from '../services/session'

export type HomeData = {
  /** 轮播媒体；null = 接口未取到，回落演示数据；[] = 接口成功但没有「是否app显示=是」的记录 */
  media: MediaItem[] | null
  /** 整体进度；null = 接口未取到，回落演示数据 */
  progress: TypeProgress[] | null
  /** 缓存的后端点位数；null = 位置接口未取到 */
  positions: number | null
  /** 是否至少有一个模块拿到了实时数据 */
  live: boolean
  /** 是否尝试过请求后端（用于区分「演示登录」与「接口失败」） */
  attempted: boolean
  /** 数据所属账号，用于切换账号时立即失效，避免串用旧账号数据 */
  account: string
  /** 真实登录但首屏接口未返回：页面用加载遮罩遮住演示数据，避免两次内容跳变 */
  loading: boolean
}

const INITIAL: HomeData = {
  media: null,
  progress: null,
  positions: null,
  live: false,
  attempted: false,
  account: '',
  loading: false,
}

export function useHomeData(): HomeData {
  const { user } = useAuth()
  const canUseApi = Boolean(user && !user.demo && readToken())
  const account = user?.account ?? ''
  const [data, setData] = useState<HomeData>(() => ({ ...INITIAL, loading: canUseApi }))

  useEffect(() => {
    if (!canUseApi) return
    let cancelled = false

    Promise.allSettled([
      fetchCarouselMedia(3),
      fetchOverallProgress(),
      fetchEngineeringPositions(),
    ]).then(([mediaResult, progressResult, positionsResult]) => {
      if (cancelled) return
      const media = mediaResult.status === 'fulfilled' ? mediaResult.value : null
      const progress = progressResult.status === 'fulfilled' ? progressResult.value : null
      const positions = positionsResult.status === 'fulfilled' ? positionsResult.value : null
      setData({
        media,
        progress,
        positions,
        live: media !== null || progress !== null || positions !== null,
        attempted: true,
        account,
        loading: false,
      })
    })

    return () => { cancelled = true }
  }, [canUseApi, account])

  // 演示登录、未登录或切换账号的瞬间直接回落到演示数据，不发请求也不沿用旧账号数据
  return canUseApi && data.account === account ? data : { ...INITIAL, loading: canUseApi }
}
