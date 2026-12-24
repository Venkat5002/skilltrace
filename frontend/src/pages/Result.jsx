// A finished test. Students see this only after the instructor releases the results.
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, X } from 'lucide-react'
import { useData } from '../api'
import { useAuth } from '../auth'
import { ButtonLink, Empty, Figures, Loaded, Outcome, Section, TopicBars, showDate } from '../ui'
import { Recommendations } from './Dashboard'

function Answer({ question, number }) {
  const { options, correct_index: correct, selected_index: selected } = question
  return (
    <li className="px-4 py-4 sm:px-5">
      <p className="font-semibold break-words whitespace-pre-wrap">{number}. {question.text}</p>
      <ul className="mt-2 space-y-1">
        {options.map((option, i) => (
          <li key={i} className={`flex gap-2 rounded px-2 py-1 ${i === correct ? 'bg-emerald-50 font-semibold text-emerald-900' : i === selected ? 'bg-red-50 text-red-900' : 'text-muted'}`}>
            <span className="mt-1 w-4 shrink-0" aria-hidden="true">
              {i === correct ? <Check size={16} /> : i === selected && <X size={16} />}
            </span>
            <span className="min-w-0 break-words">
              {option}
              {i === correct && <span className="font-normal"> (correct answer)</span>}
              {i === selected && <span className="font-normal"> (chosen)</span>}
            </span>
          </li>
        ))}
      </ul>
      {selected === null && <p className="mt-2 text-sm font-semibold text-red-800">Not answered</p>}
      <p className="mt-2 text-sm text-muted">{question.topic}{question.explanation && `: ${question.explanation}`}</p>
    </li>
  )
}

export default function Result() {
  const { id } = useParams()
  const { user } = useAuth()
  const { data, error } = useData(`/attempts/${id}/result`)
  const isStudent = user.role === 'student'

  if (error?.includes('not released')) {
    return (
      <div className="max-w-lg">
        <h1 className="text-3xl font-bold">Test submitted</h1>
        <p className="mt-3 mb-6 text-muted">Your answers are saved. You will see your score and the correct answers here once your instructor releases the results.</p>
        <ButtonLink to="/">Go to dashboard</ButtonLink>
      </div>
    )
  }
  if (!data) return <Loaded data={null} error={error} />

  const back = isStudent ? `/courses/${data.course_id}?tab=Tests` : `/assessments/${data.assessment_id}`
  return (
    <>
      <Link to={back} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
        <ArrowLeft size={16} /> Back
      </Link>
      <h1 className="text-3xl font-bold text-balance">{data.title}</h1>
      <p className="mt-1 mb-6 text-muted">{!isStudent && `${data.student}, `}submitted {showDate(data.submitted_at)}</p>
      <Figures items={[
        ['Score', `${data.percent}%`], ['Correct answers', `${data.correct} of ${data.total}`],
        ['Needed to pass', `${data.passing_percent}%`], ['Outcome', <Outcome key="o" passed={data.passed} />],
      ]} />
      <Section title="Score by topic" note="The dotted line marks 50%."><TopicBars topics={data.topics} /></Section>
      <Section title="What to study next">
        {data.recommendations.length > 0 ? <Recommendations items={data.recommendations} />
          : <Empty>Every topic is at 50% or above in this test.</Empty>}
      </Section>
      <Section title="Answers">
        <ol className="divide-y divide-line rounded-lg border border-line bg-white">
          {data.questions.map((q, i) => <Answer key={q.id} question={q} number={i + 1} />)}
        </ol>
      </Section>
    </>
  )
}
