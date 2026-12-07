import { useState } from 'react'
import { progressOf } from '../constant/rural_areas-data'
import { averageProgress } from '../services/progress'
import {
  canEditProgress, clearProgressNotice, consumeProgressNotice, saveProgressValues,
  validateProgressValue, type ProgressUpdateInput,
} from '../services/projectProgress'
import EmptyState from './EmptyState'
import './EngineeringProgress.css'

type EditorState = { id: number; editing: boolean; draft: Record<number, string>; error: string }

const INITIAL_EDITOR: EditorState = { id: -1, editing: false, draft: {}, error: '' }

/** 工序进度：默认只读；点「编辑进度」后逐项填写累计进度，点「保存」提交后端 /api/progress/update */
export default function EngineeringProgress({ engineeringId }: { engineeringId: number }) {
  const [editor, setEditor] = useState<EditorState>(INITIAL_EDITOR)
  const [saving, setSaving] = useState(false)
  // 保存成功后目录刷新会重挂载子树，结果由服务的模块级一次性消息带过来
  const [notice, setNotice] = useState(() => consumeProgressNotice()?.text ?? '')
  const items = progressOf(engineeringId)
  // 草稿按工程 id 存放，切换工程时旧编辑状态自动失效
  const active = editor.id === engineeringId ? editor : INITIAL_EDITOR
  const editing = active.editing
  const draft = active.draft

  const displayed = items.map((item) => {
    const value = draft[item.id]
    return {
      ...item,
      total: value ? Number(value) || 0 : Math.max(0, Math.min(100, item.total_num ?? 0)),
    }
  })
  const average = averageProgress(displayed.map((item) => item.total))

  function beginEdit() {
    const initial: Record<number, string> = {}
    items.forEach((item) => {
      initial[item.id] = String(Math.max(0, Math.min(100, item.total_num ?? 0)))
    })
    setNotice('')
    setEditor({ id: engineeringId, editing: true, draft: initial, error: '' })
  }

  function changeValue(id: number, value: string) {
    setEditor({ ...active, id: engineeringId, error: '', draft: { ...draft, [id]: value } })
  }

  function cancelEdit() {
    setEditor({ id: engineeringId, editing: false, draft: {}, error: '' })
  }

  async function save() {
    const updates: ProgressUpdateInput[] = []
    for (const item of items) {
      const result = validateProgressValue(draft[item.id] ?? '', '累计进度')
      if (!result.ok) {
        setEditor({ ...active, id: engineeringId, error: result.error })
        return
      }
      const current = Math.max(0, Math.min(100, item.total_num ?? 0))
      // 后端 dayNum 是本次增量且不接受负数，累计进度不允许回退
      if (result.value < current) {
        setEditor({
          ...active,
          id: engineeringId,
          error: `${item.label}累计进度不能小于当前值 ${current}%`,
        })
        return
      }
      updates.push({ key: item.item_key, currentTotal: current, targetTotal: result.value })
    }

    clearProgressNotice()
    setSaving(true)
    try {
      await saveProgressValues(engineeringId, updates)
    } catch (error) {
      setSaving(false)
      setEditor({
        ...active,
        id: engineeringId,
        editing: true,
        error: error instanceof Error ? error.message : '保存失败，请稍后重试',
      })
    }
  }

  if (items.length === 0) {
    return <EmptyState title="暂无工序进度数据" description="施工进度更新后将在此展示" icon="road" compact />
  }

  return (
    <div className="engineering-progress">
      <div className="engineering-progress__toolbar">
        <div className="engineering-progress__summary">
          <span>工序平均完成度</span>
          <strong className="tabular">{average}%</strong>
        </div>
        {canEditProgress() && (
          <div className="engineering-progress__buttons">
            {editing && (
              <button
                type="button"
                className="engineering-progress__action is-ghost"
                onClick={cancelEdit}
                disabled={saving}
              >
                取消
              </button>
            )}
            <button
              type="button"
              className="engineering-progress__action"
              onClick={editing ? save : beginEdit}
              disabled={saving}
            >
              {saving ? '保存中…' : editing ? '保存' : '编辑进度'}
            </button>
          </div>
        )}
      </div>

      {notice && <p className="engineering-progress__notice" role="status">{notice}</p>}
      {active.error && <p className="engineering-progress__error" role="alert">{active.error}</p>}

      <ul className="engineering-progress__list">
        {displayed.map((item) => {
          const value = Math.max(0, Math.min(100, item.total))
          return (
            <li className="engineering-progress__item" key={item.id}>
              <div className="engineering-progress__head">
                <span className="engineering-progress__label">{item.label}</span>
                {editing ? (
                  <label className="engineering-progress__edit">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      step={1}
                      value={draft[item.id] ?? ''}
                      aria-label={`${item.label}累计进度`}
                      onChange={(event) => changeValue(item.id, event.target.value)}
                      disabled={saving}
                    />
                    <span>%</span>
                  </label>
                ) : (
                  <span className="engineering-progress__values tabular">
                    <span className="engineering-progress__day">昨日 +{item.day_num ?? 0}{item.unit ?? ''}</span>
                    <strong>{value}{item.unit ?? '%'}</strong>
                  </span>
                )}
              </div>
              <div
                className="engineering-progress__track"
                role="progressbar"
                aria-label={`${item.label}进度`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={value}
              >
                <span className="engineering-progress__fill" style={{ width: `${value}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
