import { useMemo, useState } from 'react'
import { useApp } from '../../store.jsx'
import Icon from '../../components/Icon.jsx'
import { Seg } from '../../components/ui.jsx'
import { todayISO } from '../../lib/dates.js'
import { checkinsRecentes } from '../../lib/amigos.js'
import { pesagensOrdenadas } from '../../lib/metrics.js'
import { BONUS_META, LIGAS, PERIODOS, PONTOS_POSICAO, calcularRanking } from '../../lib/ranking.js'

const MEDALHA = ['🥇', '🥈', '🥉']
const fmt = (n, decimal) => (decimal ? Math.round(n * 10) / 10 : Math.round(n)).toLocaleString('pt-BR')

// Ranking e torneio entre amigos. Avatar vem de Amigos.jsx (evita import circular).
export default function Ranking({ D, uid, Avatar, irAmigos }) {
  const { s } = useApp()
  const [periodo, setPeriodo] = useState('semana')
  const [aberta, setAberta] = useState(null)
  const hoje = todayISO()

  const pessoas = useMemo(() => {
    const amigosIds = D.amizades.filter((a) => a.status === 'aceita').map((a) => (a.de === uid ? a.para : a.de))
    const ids = [uid, ...amigosIds.filter((id) => id !== uid && D.perfis[id])]
    return ids.map((id) => {
      if (id === uid) {
        // meus números vêm deste aparelho, sempre atualizados
        const ch = Object.fromEntries(checkinsRecentes(s, hoje, 30).map((c) => [c.data, c]))
        const pesos = pesagensOrdenadas(s).filter((p) => p.kg > 0).map((p) => ({ d: p.data, kg: p.kg }))
        return { uid: id, perfil: D.eu, checkins: ch, pesos }
      }
      return { uid: id, perfil: D.perfis[id], checkins: D.checkins[id] || {}, pesos: D.perfis[id]?.resumo?.pesos || [] }
    })
  }, [D, uid, s, hoje])

  const R = useMemo(() => calcularRanking(pessoas, periodo, hoje), [pessoas, periodo, hoje])
  const por = Object.fromEntries(pessoas.map((p) => [p.uid, p]))
  const nome = (u) => (u === uid ? 'Você' : por[u]?.perfil?.apelido || 'Amigo')
  const sozinho = pessoas.length < 2
  const campeao = R.geral[0]?.total > 0 ? R.geral[0] : null
  const meuGeral = R.geral.find((g) => g.uid === uid)

  return (
    <>
      <div className="ev-abas"><Seg value={periodo} onChange={setPeriodo} options={PERIODOS.map(([k, n]) => [k, n])} /></div>

      {sozinho && (
        <div className="note" style={{ marginBottom: 12 }}>
          O torneio é mais divertido com amigos. Você já pode acumular pontos, mas ninguém compete com você ainda.{' '}
          <button className="btn sm" onClick={irAmigos}>Adicionar amigo</button>
        </div>
      )}

      <section className="card rk-geral">
        <div className="row">
          <h2 className="sp"><Icon name="trofeu" /> Torneio {periodo === 'semana' ? 'da semana' : 'do mês'}</h2>
          {meuGeral && <span className="chip acc">{meuGeral.total} pts</span>}
        </div>
        <p className="mut small" style={{ margin: '0 0 8px' }}>
          Em cada liga, o 1º ganha {PONTOS_POSICAO[0]} pts, o 2º {PONTOS_POSICAO[1]}, o 3º {PONTOS_POSICAO[2]} e assim por diante. Bater a meta da liga vale +{BONUS_META}. Quem somar mais é o campeão.
        </p>
        {campeao && (
          <div className="rk-campeao" aria-live="polite">
            <Icon name="medalha" /> <b>{nome(campeao.uid)}</b> está na frente com {campeao.total} pts
          </div>
        )}
        <ol className="rk-lista">
          {R.geral.map((g) => (
            <li key={g.uid} className={'rk-linha' + (g.uid === uid ? ' eu' : '')}>
              <span className="rk-pos" aria-label={`${g.pos + 1}º lugar`}>{g.total > 0 && MEDALHA[g.pos] ? MEDALHA[g.pos] : g.pos + 1}</span>
              <Avatar perfil={por[g.uid]?.perfil} tam={36} eu={g.uid === uid} />
              <span className="sp rk-nome">
                <b>{nome(g.uid)}</b>
                <small className="mut">{g.vitorias} {g.vitorias === 1 ? 'liga liderada' : 'ligas lideradas'} · {g.metas} {g.metas === 1 ? 'meta batida' : 'metas batidas'}</small>
              </span>
              <b className="rk-pts">{g.total}<small> pts</small></b>
            </li>
          ))}
        </ol>
      </section>

      <div className="row" style={{ margin: '16px 0 8px' }}><h2 className="sp" style={{ margin: 0 }}>Ligas</h2><span className="mut small">{R.n} dias · desde {R.inicio.slice(8)}/{R.inicio.slice(5, 7)}</span></div>
      <div className="rk-ligas">
        {R.ligas.map((l) => {
          const aberto = aberta === l.id
          const linhas = aberto ? l.linhas : l.linhas.slice(0, 3)
          const minha = l.linhas.find((x) => x.uid === uid)
          return (
            <article className="card rk-liga" key={l.id} style={{ '--liga': l.cor }}>
              <header className="rk-liga-topo">
                <span className="rk-icone"><Icon name={l.icone} /></span>
                <div className="sp">
                  <b>{l.nome}</b>
                  <div className="mut small">{l.desc}</div>
                </div>
              </header>
              <div className="rk-meta">
                <span>Meta: <b>{fmt(l.alvo, l.decimal)} {l.un}</b></span>
                <span className="mut small">{l.regra}</span>
              </div>
              <ol className="rk-lista">
                {linhas.map((x) => {
                  const pct = l.alvo > 0 ? Math.min(100, Math.round((x.valor / l.alvo) * 100)) : 0
                  return (
                    <li key={x.uid} className={'rk-linha' + (x.uid === uid ? ' eu' : '')}>
                      <span className="rk-pos">{x.pts > 0 && MEDALHA[x.pos] ? MEDALHA[x.pos] : x.pos + 1}</span>
                      <Avatar perfil={por[x.uid]?.perfil} tam={30} eu={x.uid === uid} />
                      <span className="sp rk-nome">
                        <b>{nome(x.uid)}{x.bateu && <em className="rk-bateu" title="Meta batida"> ✓ meta</em>}</b>
                        <span className="rk-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: pct + '%' }} /></span>
                        <small className="mut">{fmt(x.valor, l.decimal)} {l.un}{x.detalhe ? ` · ${x.detalhe}` : ''}</small>
                      </span>
                      <b className="rk-pts">{x.pts}<small> pts</small></b>
                    </li>
                  )
                })}
              </ol>
              {l.linhas.length > 3 && (
                <button className="btn sm ghost" onClick={() => setAberta(aberto ? null : l.id)} aria-expanded={aberto}>{aberto ? 'Mostrar menos' : `Ver todos (${l.linhas.length})`}</button>
              )}
              {!aberto && minha && minha.pos >= 3 && l.linhas.length > 3 && <div className="mut small" style={{ marginTop: 6 }}>Você está em {minha.pos + 1}º com {minha.pts} pts.</div>}
            </article>
          )
        })}
      </div>
      <p className="mut small" style={{ marginTop: 12 }}>
        Os números dos amigos vêm do que eles compartilham (treino, dieta, água e pesagens). Quem deixa o progresso privado nas configurações não pontua. {LIGAS.length} ligas, todas contam para o torneio.
      </p>
    </>
  )
}
