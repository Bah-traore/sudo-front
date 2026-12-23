import '../App.css'
import { AuthGate } from './AuthGate'
import { AppRouter } from './router'
import { AppShell } from '../components/layout/AppShell'

export default function App() {
  return (
    <AuthGate>
      <AppShell>
        <AppRouter />
      </AppShell>
    </AuthGate>
  )
}
