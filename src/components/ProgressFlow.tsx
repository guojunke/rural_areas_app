import { FLOW_STAGES } from '../constant/business'
import './ProgressFlow.css'

type ProgressFlowProps = {
  /** 当前阶段索引（0-based）：索引之前的阶段视为已完成 */
  current: number
  /** 可选：覆盖默认阶段定义 */
  stages?: readonly string[]
}

/** 通用审批流程时间轴：所有详情页共用，流程一致、只换数据 */
export default function ProgressFlow({ current, stages = FLOW_STAGES }: ProgressFlowProps) {
  const total = stages.length
  const percent = Math.round((Math.min(current, total) / total) * 100)

  return (
    <div className="progress-flow">
      <div className="progress-flow__meta">
        <span>审批流程</span>
        <strong className="tabular">{percent}% · {Math.min(current, total)}/{total} 阶段</strong>
      </div>
      <ol className="progress-flow__list">
        {stages.map((stage, index) => {
          const state = index < current ? 'done' : index === current ? 'active' : 'pending'
          return (
            <li className={`progress-flow__step is-${state}`} key={stage}>
              <span className="progress-flow__node" aria-hidden="true">
                {state === 'done' ? '✓' : index + 1}
              </span>
              <span className="progress-flow__label">
                {stage}
                {state === 'active' && <em>进行中</em>}
                {state === 'pending' && <em>待办理</em>}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
