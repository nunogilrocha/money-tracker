import { useState, type FormEvent } from 'react'
import {
  createCategory, deleteCategory, mergeCategory, orderCategories, renameGroup, updateCategory,
  Refused, type Category, type Me,
} from './api'
import { explain } from './errors'
import { byGroup, moveCategory, moveGroup } from './groups'
import { band, deleteButton, focusRing, mainButton, plainButton, quietButton, textInput } from './styles'
import { useTheme } from './theme'
import { Chevron, PageTitle, Plus, Segments, Sheet } from './ui'

type Kind = Category['kind']

interface Props {
  me: Me
  categories: Category[]
  onChanged: () => void
}

export function Settings({ me, categories, onChanged }: Props) {
  const [theme, setTheme] = useTheme()
  const [kind, setKind] = useState<Kind>('expense')
  const [open, setOpen] = useState<Category | 'new'>()
  const [group, setGroup] = useState<string>()
  const [sorting, setSorting] = useState(false)
  // The new order, shown at once while it is being saved.
  const [draft, setDraft] = useState<Category[]>()
  const [error, setError] = useState('')

  const all = draft ?? categories.filter((c) => c.kind === kind)
  const shown = all.filter((c) => !c.hidden)
  const hidden = all.filter((c) => c.hidden)

  const reorder = async (next: Category[]) => {
    setDraft([...next, ...hidden])
    setError('')
    try {
      await orderCategories([...next, ...hidden].map((c) => c.id))
      onChanged()
    } catch (e) {
      setDraft(undefined)
      setError(explain(e))
    }
  }
  const finish = () => { setSorting(false); setDraft(undefined) }

  const mover = (name: string, move: (by: 1 | -1) => Category[], first: boolean, last: boolean) => (
    <span className="flex shrink-0">
      <button type="button" disabled={first} aria-label={`Subir ${name}`} onClick={() => reorder(move(-1))} className={`grid size-11 place-items-center rounded-lg active:bg-line disabled:opacity-25 ${focusRing}`}><Chevron to="up" /></button>
      <button type="button" disabled={last} aria-label={`Descer ${name}`} onClick={() => reorder(move(1))} className={`grid size-11 place-items-center rounded-lg active:bg-line disabled:opacity-25 ${focusRing}`}><Chevron to="down" /></button>
    </span>
  )

  const row = (c: Category) => (
    <li key={c.id}>
      <button type="button" onClick={() => setOpen(c)} className={`flex min-h-12 w-full items-center justify-between gap-3 text-left active:bg-line ${focusRing}`}>
        <span className="min-w-0 truncate">{c.name}</span>
        <span className="text-soft"><Chevron to="right" /></span>
      </button>
    </li>
  )

  const groups = byGroup(shown)
  return (
    <main className="mx-auto max-w-xl px-5 pt-4">
      <PageTitle title="Definições" />
      <h2 className="mt-3 mb-2 text-lg font-semibold">Tema</h2>
      <Segments
        label="Tema"
        value={theme}
        options={[{ value: 'auto', label: 'Automático' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Escuro' }]}
        onChange={setTheme}
      />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-lg font-semibold">Categorias</h2>
        <Segments
          label="Tipo de categoria"
          value={kind}
          options={[{ value: 'expense', label: 'Despesas' }, { value: 'income', label: 'Entradas' }]}
          onChange={(k) => { finish(); setKind(k) }}
        />
      </div>
      <div className="mt-3 flex gap-2">
        {sorting
          ? <button type="button" onClick={finish} className={`flex-1 ${mainButton}`}>Concluir</button>
          : (
            <>
              <button type="button" onClick={() => setOpen('new')} className={`flex flex-1 items-center justify-center gap-2 ${plainButton}`}><Plus /> Nova categoria</button>
              <button type="button" onClick={() => setSorting(true)} className={quietButton}>Ordenar</button>
            </>
          )}
      </div>
      {error && <p role="alert" className="mt-3 font-medium text-alert">{error}</p>}

      {groups.map((g, gi) => (
        <section key={g.name} className="mt-4">
          <div className={band}>
            <h3 className="min-w-0 truncate">{g.name}</h3>
            {sorting
              ? mover(`grupo ${g.name}`, (by) => moveGroup(shown, g.name, by), gi === 0, gi === groups.length - 1)
              : (
                <button type="button" aria-label={`Mudar nome do grupo ${g.name}`} onClick={() => setGroup(g.name)} className={`-mr-2.5 grid size-11 shrink-0 place-items-center rounded-lg text-soft active:bg-line ${focusRing}`}>
                  <svg viewBox="0 0 24 24" aria-hidden className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5" />
                  </svg>
                </button>
              )}
          </div>
          <ul className="divide-y divide-line">
            {g.items.map((c, i) => sorting
              ? (
                <li key={c.id} className="flex min-h-12 items-center justify-between gap-3">
                  <span className="min-w-0 truncate">{c.name}</span>
                  {mover(c.name, (by) => moveCategory(shown, c.id, by), i === 0, i === g.items.length - 1)}
                </li>
              )
              : row(c))}
          </ul>
        </section>
      ))}
      {hidden.length > 0 && !sorting && (
        <section className="mt-6">
          <h3 className={band}>Escondidas</h3>
          <ul className="divide-y divide-line text-soft">{hidden.map(row)}</ul>
        </section>
      )}
      <p className="mt-10 text-sm text-soft">Entraste como {me.email}</p>

      {open && (
        <CategorySheet
          key={open === 'new' ? 'new' : open.id}
          category={open === 'new' ? undefined : open}
          kind={kind}
          siblings={categories.filter((c) => c.kind === kind)}
          onClose={() => setOpen(undefined)}
          onChanged={() => { setOpen(undefined); setDraft(undefined); onChanged() }}
        />
      )}
      {group !== undefined && (
        <GroupSheet
          kind={kind}
          group={group}
          onClose={() => setGroup(undefined)}
          onChanged={() => { setGroup(undefined); setDraft(undefined); onChanged() }}
        />
      )}
    </main>
  )
}

function GroupSheet({ kind, group, onClose, onChanged }: {
  kind: Kind
  group: string
  onClose: () => void
  onChanged: () => void
}) {
  const [name, setName] = useState(group)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!name.trim()) return setError('Escreve o nome do grupo.')
    setBusy(true)
    setError('')
    try {
      await renameGroup(kind, group, name)
      onChanged()
    } catch (err) {
      setError(err instanceof Refused && err.code === 'name_taken' ? 'Já existe um grupo com esse nome.' : explain(err))
      setBusy(false)
    }
  }

  return (
    <Sheet title={`Grupo ${group}`} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <label className="block">
          <span className="text-sm text-soft">Nome do grupo</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" className={textInput} />
        </label>
        {error && <p role="alert" className="mt-3 font-medium text-alert">{error}</p>}
        <button type="submit" disabled={busy} className={`mt-4 w-full ${mainButton}`}>Guardar nome</button>
      </form>
    </Sheet>
  )
}

const NEW_GROUP = '\n'

function CategorySheet({ category, kind, siblings, onClose, onChanged }: {
  category?: Category
  kind: Kind
  siblings: Category[]
  onClose: () => void
  onChanged: () => void
}) {
  const groups = byGroup(siblings).map((g) => g.name)
  const [name, setName] = useState(category?.name ?? '')
  const [group, setGroup] = useState(category?.group_name ?? groups[0] ?? NEW_GROUP)
  const [newGroup, setNewGroup] = useState('')
  const [into, setInto] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (action: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
      onChanged()
    } catch (e) {
      setError(explain(e))
      setBusy(false)
    }
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    const group_name = (group === NEW_GROUP ? newGroup : group).trim()
    if (!name.trim()) return setError('Escreve o nome da categoria.')
    if (!group_name) return setError('Escreve o nome do grupo.')
    run(() => category
      ? updateCategory(category.id, { name, group_name, hidden: category.hidden })
      : createCategory({ kind, name, group_name }))
  }

  const merge = () => {
    const target = siblings.find((c) => String(c.id) === into)
    if (!category || !target) return setError('Escolhe a categoria que fica.')
    if (confirm(`Juntar "${category.name}" a "${target.name}"? Registos que mudam: ${category.used}. "${category.name}" desaparece e não dá para desfazer.`)) {
      run(() => mergeCategory(category.id, target.id))
    }
  }

  return (
    <Sheet title={category ? category.name : 'Nova categoria'} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <label className="block">
          <span className="text-sm text-soft">Nome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" className={textInput} />
        </label>
        <label className="mt-3 block">
          <span className="text-sm text-soft">Grupo</span>
          <select value={group} onChange={(e) => setGroup(e.target.value)} className={textInput}>
            {groups.map((g) => <option key={g} value={g}>{g}</option>)}
            <option value={NEW_GROUP}>Novo grupo…</option>
          </select>
        </label>
        {group === NEW_GROUP && (
          <label className="mt-3 block">
            <span className="text-sm text-soft">Nome do novo grupo</span>
            <input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} maxLength={40} autoComplete="off" className={textInput} />
          </label>
        )}
        {error && <p role="alert" className="mt-3 font-medium text-alert">{error}</p>}
        <button type="submit" disabled={busy} className={`mt-4 w-full ${mainButton}`}>
          {category ? 'Guardar alterações' : 'Criar categoria'}
        </button>
      </form>

      {category && (
        <>
          {siblings.length > 1 && (
            <div className="mt-6 border-t border-line pt-4">
              <h3 className="font-semibold">Juntar a outra categoria</h3>
              <p className="text-sm text-soft">
                {category.used === 0 ? 'Ainda não tem registos.' : `Registos que passam para a outra: ${category.used}.`}
              </p>
              <div className="mt-2 flex gap-2">
                <select aria-label="Categoria que fica" value={into} onChange={(e) => setInto(e.target.value)} className={textInput}>
                  <option value="">Escolher</option>
                  {siblings.filter((c) => c.id !== category.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button type="button" disabled={busy} onClick={merge} className={plainButton}>Juntar</button>
              </div>
            </div>
          )}
          <div className="mt-6 flex gap-2 border-t border-line pt-4">
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => updateCategory(category.id, {
                name: category.name, group_name: category.group_name, hidden: !category.hidden,
              }))}
              className={`flex-1 ${quietButton}`}
            >
              {category.hidden ? 'Mostrar' : 'Esconder'}
            </button>
            {category.used === 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => confirm(`Apagar "${category.name}"?`) && run(() => deleteCategory(category.id))}
                className={`flex-1 ${deleteButton}`}
              >
                Apagar
              </button>
            )}
          </div>
          {!category.hidden && (
            <p className="text-center text-sm text-balance text-soft">Escondida, deixa de aparecer ao registar. O que já registaste mantém-se.</p>
          )}
        </>
      )}
    </Sheet>
  )
}
