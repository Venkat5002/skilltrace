// A list of learning materials, used by the Learn page and by each course.
import { useState } from 'react'
import { Download, ExternalLink, FileText } from 'lucide-react'
import { downloadFile, prefetch, useData } from './api'
import { Badge, Button, ErrorNote, Loaded, Modal } from './ui'

function Reader({ path, title, onClose }) {
  const { data, error } = useData(path)
  return (
    <Modal title={title} onClose={onClose} wide>
      <Loaded data={data} error={error}>
        <div className="leading-relaxed break-words whitespace-pre-wrap">{data?.content_text}</div>
      </Loaded>
    </Modal>
  )
}

// weakTopics (optional): a Map of topic id to the student's score in it.
export default function MaterialList({ items, courseId, onDelete, weakTopics }) {
  const [reading, setReading] = useState(null)
  const [error, setError] = useState(null)
  const pathOf = (m) => `/courses/${m.course?.id ?? courseId}/materials/${m.id}`

  async function download(item) {
    setError(null)
    try {
      await downloadFile(`${pathOf(item)}/download`, item.file_name)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <>
      <div className="mb-3 empty:hidden"><ErrorNote>{error}</ErrorNote></div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-white">
        {items.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold break-words">{m.title}</p>
              <p className="text-sm break-words text-muted">
                {[m.topic?.name, m.file_name, m.description].filter(Boolean).join(' · ')}
              </p>
            </div>
            {weakTopics?.has(m.topic?.id) && <Badge look="bad">Weak topic, {weakTopics.get(m.topic.id)}%</Badge>}
            <div className="flex gap-2">
              {m.kind === 'text' && (
                <Button look="plain" onPointerEnter={() => prefetch(pathOf(m))} onFocus={() => prefetch(pathOf(m))} onClick={() => setReading(m)}>
                  <FileText size={16} /> Read
                </Button>
              )}
              {m.kind === 'file' && (
                <Button look="plain" onClick={() => download(m)}><Download size={16} /> Download</Button>
              )}
              {m.kind === 'link' && (
                <a href={m.url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-md border border-line px-3.5 py-2 text-sm font-semibold hover:bg-chalk">
                  <ExternalLink size={16} /> Open
                </a>
              )}
              {onDelete && <Button look="danger" onClick={() => onDelete(m)}>Delete</Button>}
            </div>
          </li>
        ))}
      </ul>
      {reading && <Reader path={pathOf(reading)} title={reading.title} onClose={() => setReading(null)} />}
    </>
  )
}
