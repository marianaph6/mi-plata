import { Deudas } from './pages/Deudas'
import { Gasto } from './pages/Gasto'
import { Hoy } from './pages/Hoy'
import { Mas } from './pages/Mas'
import { Pagos } from './pages/Pagos'
import { useRuta } from './lib/ruta'
import { useDatos, type Modulo } from './db'

// Máximo 3–4 pestañas. Cada una es una pantalla de src/pages.
const TABS = [
  { ruta: '/hoy', modulo: 'hoy' as Modulo, label: 'Hoy', emoji: '☀️', Pantalla: Hoy },
  { ruta: '/pagos', modulo: 'pagos' as Modulo, label: 'Pagos', emoji: '✅', Pantalla: Pagos },
  { ruta: '/deudas', modulo: 'deudas' as Modulo, label: 'Deudas', emoji: '📉', Pantalla: Deudas },
  { ruta: '/mas', modulo: null, label: 'Más', emoji: '⋯', Pantalla: Mas },
]

export default function App() {
  const { ruta, params } = useRuta()
  const esGasto = ruta.startsWith('/gasto') // registro rápido: el Atajo abre #/gasto
  const modulos = useDatos()?.cfg.modulos
  // Solo las pantallas que elegiste en Más → Qué quiero ver; si abres una escondida, vas a la primera visible.
  const tabs = TABS.filter((t) => !t.modulo || !modulos || modulos.includes(t.modulo))
  const actual = tabs.find((t) => ruta.startsWith(t.ruta)) ?? tabs[0]
  const Pantalla = esGasto ? Gasto : actual.Pantalla
  return (
    <>
      <main className="mx-auto max-w-lg px-4 pt-[calc(env(safe-area-inset-top)+1rem)] pb-28">
        <Pantalla key={ruta + params} />
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-linea bg-papel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-lg">
          {tabs.map((t) => (
            <a
              key={t.ruta}
              href={`#${t.ruta}`}
              aria-current={!esGasto && t === actual ? 'page' : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-medium ${!esGasto && t === actual ? 'text-acento' : 'text-suave'}`}
            >
              <span className="text-xl leading-6">{t.emoji}</span>
              {t.label}
            </a>
          ))}
        </div>
      </nav>
    </>
  )
}
