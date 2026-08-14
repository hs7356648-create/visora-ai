import { useCallback, useEffect, useState } from 'react'
import App from './App.tsx'
import Landing from './Landing.tsx'

function navigate(to: string) {
  if (window.location.pathname === to) return
  window.history.pushState({}, '', to)
}

export default function Root() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const onChange = () => setPath(window.location.pathname)
    window.addEventListener('popstate', onChange)
    return () => window.removeEventListener('popstate', onChange)
  }, [])

  const enterApp = useCallback(() => {
    navigate('/app')
    setPath('/app')
  }, [])

  const goHome = useCallback(() => {
    navigate('/')
    setPath('/')
  }, [])

  if (path.startsWith('/app')) return <App onHome={goHome} />
  return <Landing onEnter={enterApp} />
}
