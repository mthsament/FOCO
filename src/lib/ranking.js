import { addDays } from './dates.js'
import { estadoDoMembro } from './amigos.js'

// Ranking entre amigos: várias ligas, cada uma com uma meta. Quem faz mais pontos em cada liga
// ganha pontos de torneio; a soma decide o campeão do período.
// Tudo é calculado no aparelho a partir do que os amigos já compartilham (check-ins e pesos do resumo).

export const PERIODOS = [
  ['semana', 'Semana', 7],
  ['mes', 'Mês', 30],
]

// Pontos de torneio por colocação (1º, 2º, 3º…) e bônus por bater a meta da liga
export const PONTOS_POSICAO = [10, 7, 5, 3, 2, 1]
export const BONUS_META = 5

const r1 = (n) => Math.round(n * 10) / 10

// Estado de cada dia (ok/rest/miss/pend) do mais antigo ao de hoje
function diasDo(checkins, tipo, datas, hoje) {
  return datas.map((d) => estadoDoMembro(checkins?.[d], tipo, d, hoje))
}
// Dias cumpridos (descanso não conta como cumprido, mas também não quebra a sequência)
const contaOk = (estados) => estados.filter((e) => e === 'ok').length
// Sequência atual: hoje ainda em aberto não quebra
function sequenciaAtual(estados) {
  let n = 0
  for (let i = estados.length - 1; i >= 0; i--) {
    const e = estados[i]
    if (e === 'ok') n++
    else if (e === 'pend' && i === estados.length - 1) continue
    else if (e === 'rest') continue
    else break
  }
  return n
}

// Quanto peso a pessoa perdeu no período (kg). pesos: [{ d, kg }] em qualquer ordem.
export function perdaNoPeriodo(pesos, inicio, hoje) {
  const l = (pesos || []).filter((p) => p?.d && p.kg > 0 && p.d <= hoje).sort((a, b) => a.d.localeCompare(b.d))
  if (!l.length) return null
  const ultimo = l[l.length - 1]
  const antes = l.filter((p) => p.d < inicio)
  const base = antes.length ? antes[antes.length - 1] : l.find((p) => p.d >= inicio)
  if (!base || base.d === ultimo.d) return null // só uma pesagem: não dá para comparar
  return r1(base.kg - ultimo.kg)
}

// Cada liga calcula, para uma pessoa, { pts, valor, texto, detalhe }.
// meta: quanto vale "bater a meta" (por período). alvo(periodoDias) devolve o número a alcançar.
export const LIGAS = [
  {
    id: 'constancia', nome: 'Liga Constância', icone: 'flame', cor: '#ff7a1a',
    desc: 'Dias perfeitos: treino (ou descanso), dieta e água em dia. A liga mais difícil.',
    regra: '15 pts por dia perfeito + 3 pts por dia da sequência atual',
    alvo: (n) => Math.round(n * 0.6), un: 'dias perfeitos',
    calc: ({ ch, datas, hoje }) => {
      const geral = diasDo(ch, 'geral', datas, hoje)
      const perfeito = geral.map((e, i) => e === 'ok' && !!ch?.[datas[i]]?.agua)
      const dias = perfeito.filter(Boolean).length
      let seq = 0
      for (let i = perfeito.length - 1; i >= 0; i--) { if (perfeito[i]) seq++; else if (i === perfeito.length - 1) continue; else break }
      return { pts: dias * 15 + seq * 3, valor: dias, detalhe: seq ? `sequência ${seq}` : '' }
    },
  },
  {
    id: 'treino', nome: 'Liga Ferro', icone: 'treino', cor: '#e5484d',
    desc: 'Quem mais treina e mantém a sequência de treinos.',
    regra: '10 pts por treino feito + 2 pts por dia da sequência atual',
    alvo: (n) => Math.max(3, Math.round((n / 7) * 4)), un: 'treinos',
    calc: ({ ch, datas, hoje }) => {
      const e = diasDo(ch, 'treino', datas, hoje)
      const dias = contaOk(e)
      const seq = sequenciaAtual(e)
      return { pts: dias * 10 + seq * 2, valor: dias, detalhe: seq ? `sequência ${seq}` : '' }
    },
  },
  {
    id: 'dieta', nome: 'Liga Prato Cheio', icone: 'dieta', cor: '#2fb36b',
    desc: 'Quem segue a dieta com mais regularidade.',
    regra: '10 pts por dia de dieta em dia + 2 pts por dia da sequência atual',
    alvo: (n) => Math.round(n * 0.7), un: 'dias de dieta',
    calc: ({ ch, datas, hoje }) => {
      const e = diasDo(ch, 'dieta', datas, hoje)
      const dias = contaOk(e)
      const seq = sequenciaAtual(e)
      return { pts: dias * 10 + seq * 2, valor: dias, detalhe: seq ? `sequência ${seq}` : '' }
    },
  },
  {
    id: 'agua', nome: 'Liga Hidratação', icone: 'gota', cor: '#2f9bff',
    desc: 'Quem bate a meta de água todo dia e bebe mais no total.',
    regra: '10 pts por dia com a meta batida + 2 pts por dia da sequência + 1 pt por litro',
    alvo: (n) => Math.round(n * 0.8), un: 'dias com a meta batida',
    calc: ({ ch, datas, hoje }) => {
      const e = diasDo(ch, 'agua', datas, hoje)
      const dias = contaOk(e)
      const seq = sequenciaAtual(e)
      const litros = datas.reduce((t, d) => t + (ch?.[d]?.agua_ml || 0), 0) / 1000
      return { pts: dias * 10 + seq * 2 + Math.floor(litros), valor: dias, detalhe: `${r1(litros).toLocaleString('pt-BR')} L no total` }
    },
  },
  {
    id: 'peso', nome: 'Liga Peso Pluma', icone: 'evolucao', cor: '#8b6cf0',
    desc: 'Quem mais perde peso no período (precisa de pelo menos 2 pesagens).',
    regra: '100 pts por kg perdido',
    alvo: (n) => (n >= 30 ? 2 : 0.5), un: 'kg perdidos', decimal: true,
    calc: ({ pesos, inicio, hoje }) => {
      const perda = perdaNoPeriodo(pesos, inicio, hoje)
      if (perda == null) return { pts: 0, valor: 0, detalhe: 'sem pesagens para comparar', vazio: true }
      return { pts: Math.max(0, Math.round(perda * 100)), valor: Math.max(0, perda), detalhe: perda < 0 ? `ganhou ${r1(-perda).toLocaleString('pt-BR')} kg` : '' }
    },
  },
]

// pessoas: [{ uid, perfil, checkins: { [data]: {...} }, pesos: [{d, kg}] }]
export function calcularRanking(pessoas, periodoId, hoje) {
  const n = PERIODOS.find((p) => p[0] === periodoId)?.[2] || 7
  const inicio = addDays(hoje, -(n - 1))
  const datas = Array.from({ length: n }, (_, i) => addDays(inicio, i))

  const ligas = LIGAS.map((liga) => {
    const alvo = liga.alvo(n)
    const linhas = pessoas.map((p) => {
      const r = liga.calc({ ch: p.checkins, pesos: p.pesos, datas, inicio, hoje })
      return { uid: p.uid, ...r, bateu: !r.vazio && r.valor >= alvo && alvo > 0 }
    })
    linhas.sort((a, b) => b.pts - a.pts || b.valor - a.valor)
    // empates dividem a mesma colocação; sem pontos não pontua no torneio
    let pos = 0
    linhas.forEach((l, i) => {
      if (i === 0 || l.pts !== linhas[i - 1].pts) pos = i
      l.pos = pos
      l.torneio = (l.pts > 0 ? PONTOS_POSICAO[pos] || 0 : 0) + (l.bateu ? BONUS_META : 0)
    })
    return { ...liga, alvo, linhas }
  })

  const geral = pessoas.map((p) => {
    const por = ligas.map((l) => ({ id: l.id, ...l.linhas.find((x) => x.uid === p.uid) }))
    return { uid: p.uid, total: por.reduce((t, x) => t + (x.torneio || 0), 0), vitorias: por.filter((x) => x.pos === 0 && x.pts > 0).length, metas: por.filter((x) => x.bateu).length, por }
  })
  geral.sort((a, b) => b.total - a.total || b.vitorias - a.vitorias || b.metas - a.metas)
  let pos = 0
  geral.forEach((g, i) => { if (i === 0 || g.total !== geral[i - 1].total) pos = i; g.pos = pos })

  return { ligas, geral, inicio, n }
}
