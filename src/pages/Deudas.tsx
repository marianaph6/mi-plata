import { useState } from 'react'
import { db, hoy, pagar, useDatos, type Datos, type Deuda, type Movimiento } from '../db'
import { PAGO_TARJETA, cop, diasEntre, estadoDeuda, fechaCorta, fechaDe, leerValor, mesCorto, nombreMes, planDePago, saldoTarjeta, simular, type CuotaPlan } from '../lib/plata'
import { useRuta } from '../lib/ruta'
import { Campo, Fila, Seccion, Tarjeta, boton, entrada } from '../ui'

function Simulador({ dd, e }: { dd: Deuda; e: ReturnType<typeof estadoDeuda> }) {
  const [texto, setTexto] = useState('')
  const abono = leerValor(texto)
  const s = simular(dd, e, abono)
  const registrar = async () => {
    const regla = dd.modoAbono === 'plazo' ? 'abono a capital con reducción de plazo' : 'abono a capital'
    if (!confirm(`¿Registrar un abono de ${cop(abono)} a ${dd.nombre}?\n\nRecuerda pedirlo como "${regla}".`)) return
    await db.movimientos.add({ fecha: hoy(), tipo: 'gasto', valor: abono, categoria: 'Deudas', medio: 'cuenta', nota: `Abono ${dd.nombre}`, deudaId: dd.id, abono: true, creado: Date.now() })
    setTexto('')
  }
  return (
    <div>
      <p className="text-xs text-suave">{dd.modoAbono === 'plazo' ? 'Un abono aquí reduce el plazo.' : 'Un abono aquí reduce la cuota.'}</p>
      <input inputMode="numeric" placeholder="$ valor del abono" aria-label="Valor del abono" value={abono ? cop(abono) : ''} onChange={(ev) => setTexto(ev.target.value)} className={`mt-2 ${entrada}`} />
      {abono > 0 && !s && <p className="mt-2 text-sm text-suave">Para simular, completa saldo y tasa en Datos.</p>}
      {s?.modo === 'plazo' && (
        <div className="mt-2 text-sm">
          {e.restantes != null && isFinite(e.restantes) && <Fila izq="Cuotas que faltan" der={`${e.restantes} → ${e.restantes - (s.cuotasAntes - s.cuotasDespues)}`} />}
          <Fila izq="Terminas antes" der={`${s.cuotasAntes - s.cuotasDespues} meses`} />
          <Fila izq="Te ahorras en intereses" der={<b className="text-abonar">{cop(s.interesesAhorrados)}</b>} />
        </div>
      )}
      {s?.modo === 'cuota' && (
        <div className="mt-2 text-sm">
          <Fila izq="Cuota mensual" der={`${cop(s.cuotaAntes)} → ${cop(s.cuotaDespues)}`} />
          <Fila izq="Te ahorras en intereses" der={<b className="text-abonar">{cop(s.interesesAhorrados)}</b>} />
        </div>
      )}
      {abono > 0 && (
        <button type="button" onClick={registrar} className={`mt-3 w-full ${boton('abonar')}`}>
          Ya lo aboné
        </button>
      )}
    </div>
  )
}

function TarjetaNubank({ t, movs, cambiar }: { t: Deuda; movs: Movimiento[]; cambiar: (c: Partial<Deuda>) => void }) {
  const saldo = saldoTarjeta(t, movs)
  const [texto, setTexto] = useState('')
  const valor = leerValor(texto) || saldo
  const pagos = movs.filter((m) => m.deudaId === t.id && m.tipo === 'gasto').sort((a, b) => a.fecha.localeCompare(b.fecha))
  const pagarTarjeta = async () => {
    if (!valor || !confirm(`¿Registrar pago de ${cop(valor)} a ${t.nombre} desde la cuenta?`)) return
    await db.movimientos.add({ fecha: hoy(), tipo: 'gasto', valor, categoria: PAGO_TARJETA, medio: 'cuenta', nota: `Pago ${t.nombre}`, deudaId: t.id, creado: Date.now() })
    setTexto('')
    if (valor >= saldo && t.tarjeta?.acumula && confirm('Quedó en $0. ¿Vuelves a pagar cada cargo el mismo día?'))
      cambiar({ tarjeta: { acumula: false, pagoFecha: null } })
  }
  const fecha = t.tarjeta?.pagoFecha
  return (
    <Tarjeta>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{t.nombre}</h2>
        <span className="text-2xl font-bold tabular-nums">{cop(saldo)}</span>
      </div>
      {fecha && <p className={`mt-1 text-sm ${fecha < hoy() ? 'text-alerta' : 'text-suave'}`}>Próximo pago el {fechaCorta(fecha)}</p>}
      {saldo > 0 && (
        <div className="mt-3 flex gap-2">
          <input inputMode="numeric" aria-label="Valor pagado" placeholder={cop(saldo)} value={leerValor(texto) ? cop(leerValor(texto)) : ''} onChange={(e) => setTexto(e.target.value)} className={entrada} />
          <button type="button" onClick={pagarTarjeta} className={`shrink-0 ${boton('pagar')}`}>Pagué</button>
        </div>
      )}
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm text-suave">Datos y pagos</summary>
        <Campo label="Próximo pago" tipo="fecha" valor={fecha} onGuardar={(v) => cambiar({ tarjeta: { acumula: !!t.tarjeta?.acumula, pagoFecha: (v as string) || null } })} />
        <label className="mt-3 flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 size-5" checked={!!t.tarjeta?.acumula} onChange={(e) => cambiar({ tarjeta: { pagoFecha: t.tarjeta?.pagoFecha ?? null, acumula: e.target.checked } })} />
          <span>Los cargos nuevos se suman aquí y salen de la cuenta cuando pagues la tarjeta.</span>
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Campo label="Saldo real" valor={t.saldo} onGuardar={(v) => cambiar({ saldo: v as number | null })} />
          <Campo label="Al final del día" tipo="fecha" valor={t.saldoFecha} onGuardar={(v) => v && cambiar({ saldoFecha: v as string })} />
        </div>
        {pagos.length > 0 && (
          <ul className="mt-3 text-sm">
            {[...pagos].reverse().map((m) => (
              <li key={m.id} className="flex justify-between py-0.5"><span>Pago {fechaCorta(m.fecha)}</span><span className="tabular-nums">{cop(m.valor)}</span></li>
            ))}
          </ul>
        )}
        {t.notas && <p className="mt-2 text-xs text-suave">{t.notas}</p>}
      </details>
    </Tarjeta>
  )
}

const historial = (ms: Movimiento[]) =>
  ms.length ? (
    <ul className="mt-1 text-sm">
      {[...ms].reverse().map((m) => (
        <li key={m.id}>
          <button type="button" onClick={() => confirm(`¿Borrar ${m.abono ? 'el abono' : 'la cuota'} de ${cop(m.valor)} del ${fechaCorta(m.fecha)}?`) && db.movimientos.delete(m.id!)} className="flex min-h-10 w-full items-center justify-between text-left">
            <span>{m.abono ? 'Abono' : 'Cuota'} del {fechaCorta(m.fecha)}</span>
            <span className={`tabular-nums ${m.abono ? 'text-abonar' : ''}`}>{cop(m.valor)}</span>
          </button>
        </li>
      ))}
    </ul>
  ) : (
    <p className="text-sm text-suave">Aún no hay pagos registrados.</p>
  )

/**
 * Marcar la cuota sin pasar por Pagos (sirve con solo el módulo de Deudas).
 * Aparece desde 10 días antes de que venza y hasta que se pague.
 */
function PagarCuota({ dd, e, d }: { dd: Deuda; e: ReturnType<typeof estadoDeuda>; d: Datos }) {
  const f = hoy()
  const mes = e.proximo
  const vence = fechaDe(mes, dd.dia)
  const [texto, setTexto] = useState<string | null>(null)
  const faltan = diasEntre(f, vence)
  if (faltan > 10) return null
  const valor = leerValor(texto ?? '') || dd.cuota
  const r = d.recs.find((x) => x.deudaId === dd.id && x.activo)
  const pagarla = async () => {
    // Con el pago recurrente enlazado, Pagos y Hoy también la ven pagada.
    if (r) await pagar(r, vence, valor)
    else await db.movimientos.add({ fecha: f, tipo: 'gasto', valor, categoria: 'Deudas', medio: 'cuenta', nota: dd.nombre, deudaId: dd.id, vence, creado: Date.now() })
    setTexto(null)
  }
  return (
    <div className="mt-4">
      <p className={`text-sm ${faltan < 0 ? 'font-medium text-alerta' : 'text-suave'}`}>
        Cuota de {nombreMes(mes).split(' ')[0]}: {faltan < 0 ? 'venció' : 'vence'} el {fechaCorta(vence)}
      </p>
      <div className="mt-2 flex gap-2">
        {texto != null && <input autoFocus inputMode="numeric" aria-label="Valor pagado" placeholder={cop(dd.cuota)} value={leerValor(texto) ? cop(leerValor(texto)) : ''} onChange={(ev) => setTexto(ev.target.value)} className={entrada} />}
        <button type="button" onClick={pagarla} className={`${texto == null ? 'flex-1' : 'shrink-0'} ${boton('pagar')}`}>
          {texto == null ? `Pagué ${cop(dd.cuota)}` : 'Pagué'}
        </button>
      </div>
      {texto == null && (
        <button type="button" onClick={() => setTexto('')} className="mt-1 min-h-10 text-sm text-pagar">Pagué otro valor</button>
      )}
    </div>
  )
}

/** Avance en cuotas: solo si se conoce el plazo total del crédito. */
const avance = (dd: Deuda, restantes: number | null) =>
  dd.plazoTotal && restantes != null && isFinite(restantes) ? Math.min(1, Math.max(0, (dd.plazoTotal - restantes) / dd.plazoTotal)) : null

const Barra = ({ valor }: { valor: number }) => (
  <div className="mt-2 h-2 rounded-full bg-linea" role="progressbar" aria-valuenow={Math.round(valor * 100)} aria-valuemin={0} aria-valuemax={100}>
    <div className="h-2 rounded-full bg-acento" style={{ width: `${valor * 100}%` }} />
  </div>
)

const Punto = ({ color }: { color: string }) => <span aria-hidden className={`mr-2 inline-block size-2.5 rounded-full ${color}`} />

const sumar = (plan: CuotaPlan[], k: 'interes' | 'capital' | 'otros') => plan.reduce((t, c) => t + c[k], 0)

function Detalle({ dd, d }: { dd: Deuda; d: Datos }) {
  const f = hoy()
  const e = estadoDeuda(dd, d.movs, f)
  const plan = planDePago(dd, e)
  const av = avance(dd, e.restantes)
  const cambiar = (c: Partial<Deuda>) => {
    db.deudas.update(dd.id!, c)
    // la cuota del pago recurrente sigue a la de la deuda
    if (c.cuota != null) for (const r of d.recs) if (r.deudaId === dd.id) db.recurrentes.update(r.id!, { valor: c.cuota })
  }
  const años = [...new Set(plan?.map((c) => c.mes.slice(0, 4)))].map((año) => {
    const cs = plan!.filter((c) => c.mes.startsWith(año))
    return { año, interes: sumar(cs, 'interes'), capital: sumar(cs, 'capital'), saldo: cs[cs.length - 1].saldo }
  })
  const tope = Math.max(1, ...años.map((a) => a.interes + a.capital))
  const prox = plan?.[0]

  return (
    <>
      <a href="#/deudas" className="inline-block py-2 text-suave">‹ Deudas</a>
      <h1 className="text-2xl font-bold tracking-tight">{dd.nombre}</h1>

      <section className="mt-4">
        <p className="text-sm text-suave">Debes{e.movs.length ? ' (aprox.)' : ''}</p>
        <p className="text-4xl font-bold tracking-tight tabular-nums">{e.saldo != null ? cop(e.saldo) : '—'}</p>
        {av != null && <Barra valor={av} />}
        <p className="mt-2 text-sm text-suave">
          {av != null && <>Llevas {dd.plazoTotal! - e.restantes!} de {dd.plazoTotal} cuotas. </>}
          {e.ultima ? <>Terminas en <b className="text-tinta">{mesCorto(e.ultima)}</b>.</> : 'Fin por confirmar.'}
        </p>
        <PagarCuota dd={dd} e={e} d={d} />
      </section>

      {plan && prox ? (
        <Tarjeta titulo={`Tu cuota de ${nombreMes(prox.mes).split(' ')[0]}`}>
          <div className="flex h-3 overflow-hidden rounded-full" aria-hidden>
            <div className="bg-interes" style={{ flex: prox.interes }} />
            <div className="bg-acento" style={{ flex: prox.capital }} />
            {prox.otros > 0 && <div className="bg-linea" style={{ flex: prox.otros }} />}
          </div>
          <div className="mt-2 text-sm">
            <Fila izq={<><Punto color="bg-interes" />Intereses</>} der={cop(prox.interes)} />
            <Fila izq={<><Punto color="bg-acento" />Baja tu deuda</>} der={cop(prox.capital)} />
            {prox.otros > 0 && <Fila izq={<><Punto color="bg-linea" />Seguros y otros cargos</>} der={cop(prox.otros)} />}
          </div>
          <div className="mt-2 border-t border-linea pt-2">
            <Fila izq="Intereses que te faltan" der={<b>{cop(sumar(plan, 'interes'))}</b>} />
          </div>
        </Tarjeta>
      ) : (
        <Tarjeta><p className="text-sm text-suave">Para ver intereses y cuándo terminas, completa el saldo y la tasa en <b>Datos</b>.</p></Tarjeta>
      )}

      {plan && (
        <Tarjeta titulo="Año a año">
          <p className="mb-2 flex gap-4 text-xs text-suave">
            <span><Punto color="bg-interes" />Intereses</span>
            <span><Punto color="bg-acento" />Baja tu deuda</span>
          </p>
          <ul className="space-y-3">
            {años.map((a) => (
              <li key={a.año}>
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{a.año}</span>
                  <span className="tabular-nums text-suave">queda {cop(a.saldo)}</span>
                </div>
                <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-linea">
                  <div className="bg-interes" style={{ width: `${(a.interes / tope) * 100}%` }} />
                  <div className="bg-acento" style={{ width: `${(a.capital / tope) * 100}%` }} />
                </div>
                <div className="mt-0.5 flex justify-between text-xs tabular-nums text-suave">
                  <span>{cop(a.interes)}</span>
                  <span>{cop(a.capital)}</span>
                </div>
              </li>
            ))}
          </ul>
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer py-2 text-sm text-suave">Mes a mes</summary>
            <table className="w-full text-sm tabular-nums">
              <thead className="text-left text-xs text-suave">
                <tr><th className="py-1 font-normal">Mes</th><th className="text-right font-normal">Interés</th><th className="text-right font-normal">Capital</th><th className="text-right font-normal">Queda</th></tr>
              </thead>
              <tbody>
                {plan.map((c) => (
                  <tr key={c.mes} className="border-t border-linea">
                    <td className="py-1">{mesCorto(c.mes)}</td>
                    <td className="text-right">{cop(c.interes)}</td>
                    <td className="text-right">{cop(c.capital)}</td>
                    <td className="text-right">{cop(c.saldo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </Tarjeta>
      )}

      <Seccion titulo="Simular un abono">
        <Simulador dd={dd} e={e} />
      </Seccion>

      <Seccion titulo="Pagos hechos" resumen={e.movs.length}>
        {historial(e.movs)}
      </Seccion>

      <Seccion titulo="Datos">
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Saldo" valor={dd.saldo} onGuardar={(v) => cambiar({ saldo: v as number | null })} />
          <Campo label="Fecha del saldo" tipo="fecha" valor={dd.saldoFecha} onGuardar={(v) => v && cambiar({ saldoFecha: v as string })} />
          <Campo label="Tasa E.A. (%)" tipo="porcentaje" valor={dd.tasaEA} onGuardar={(v) => cambiar({ tasaEA: v as number | null })} />
          <Campo label="Cuota" valor={dd.cuota} onGuardar={(v) => v && cambiar({ cuota: v as number })} />
          <Campo label="Cuotas que faltan" tipo="numero" valor={dd.cuotasRestantes} onGuardar={(v) => cambiar({ cuotasRestantes: v as number | null })} />
          <Campo label="Cuotas del crédito (total)" tipo="numero" valor={dd.plazoTotal} onGuardar={(v) => cambiar({ plazoTotal: v as number | null })} />
        </div>
        <p className="mt-2 text-xs text-suave">Con cada extracto, actualiza el saldo y su fecha.</p>
        {dd.notas && <p className="mt-2 text-xs text-suave">{dd.notas}</p>}
      </Seccion>
    </>
  )
}

export function Deudas() {
  const { params } = useRuta()
  const d = useDatos()
  if (!d) return null
  const f = hoy()
  const abierta = d.deudas.find((x) => x.id === Number(params.get('id')))
  if (abierta && !abierta.tarjeta) return <Detalle dd={abierta} d={d} />

  const deudas = d.deudas.filter((x) => !x.oculta).sort((a, b) => a.prioridad - b.prioridad)
  const creditos = deudas.filter((x) => !x.tarjeta).map((dd) => {
    const e = estadoDeuda(dd, d.movs, f)
    return { dd, e, plan: planDePago(dd, e) }
  })
  const conPlan = creditos.filter((c) => c.plan)
  const total = creditos.reduce((t, c) => t + (c.e.saldo ?? 0), 0) + deudas.reduce((t, x) => t + (x.tarjeta ? Math.max(0, saldoTarjeta(x, d.movs)) : 0), 0)
  const intereses = conPlan.reduce((t, c) => t + sumar(c.plan!, 'interes'), 0)
  const fin = conPlan.length === creditos.length ? creditos.map((c) => c.e.ultima ?? '').sort().at(-1) : null
  const faltan = creditos.filter((c) => !c.plan).map((c) => c.dd.nombre)
  const cambiar = (dd: Deuda, cambio: Partial<Deuda>) => db.deudas.update(dd.id!, cambio)

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Deudas</h1>
      {!deudas.length && <Tarjeta><p className="text-sm text-suave">No hay deudas para mostrar. Se cargan con tu archivo de datos (Más → Restaurar) y se eligen en Más → Qué quiero ver.</p></Tarjeta>}

      {creditos.length > 0 && (
        <section className="mt-3">
          <p className="text-sm text-suave">Debes en total</p>
          <p className="text-4xl font-bold tracking-tight tabular-nums">{cop(total)}</p>
          {fin && <p className="mt-1">Libre de deudas en <b>{mesCorto(fin)}</b></p>}
          {intereses > 0 && <p className="text-sm text-suave">Te faltan {cop(intereses)} en intereses{faltan.length > 0 && ` (sin contar ${faltan.join(', ')})`}</p>}
        </section>
      )}

      {deudas.filter((x) => x.tarjeta).map((t) => <TarjetaNubank key={t.id} t={t} movs={d.movs} cambiar={(c) => cambiar(t, c)} />)}

      {creditos.map(({ dd, e }) => {
        const av = avance(dd, e.restantes)
        return (
          <div key={dd.id} className="mt-3 rounded-2xl border border-linea bg-papel p-4">
            <a href={`#/deudas?id=${dd.id}`} className="block active:opacity-70">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">{dd.nombre}</h2>
                <span aria-hidden className="shrink-0 text-suave">›</span>
              </div>
              <p className="mt-1 text-2xl font-bold tabular-nums">{e.saldo != null ? cop(e.saldo) : <span className="text-base font-normal text-suave">Saldo por confirmar</span>}</p>
              {av != null && <Barra valor={av} />}
              <p className="mt-2 text-sm text-suave">
                {e.restantes != null && isFinite(e.restantes) ? `Faltan ${e.restantes} cuotas` : 'Cuotas por confirmar'}
                {e.ultima && `, terminas en ${mesCorto(e.ultima)}`}
              </p>
            </a>
            <PagarCuota dd={dd} e={e} d={d} />
          </div>
        )
      })}
    </>
  )
}
