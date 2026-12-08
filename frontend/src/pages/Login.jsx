import React, { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { StoreContext } from '../context/StoreContext'
import TextContent from '../components/TextContent'
import { safeNext } from '../redirects'
import { isPersonName } from '../nameRules'
import { passwordProblem } from '../passwordRules'

// Sign in or create an account on one page. After signing in, customers
// go back where they came from (?next=/checkout), or to the shop.
const Login = () => {

  const { signIn, register, sessionExpired, dismissSessionExpired } = useContext(StoreContext)
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const next = safeNext(searchParams.get('next'))
  // Remembered on first draw, since the app-wide flag is cleared as soon as this page shows.
  const [expired] = useState(() => searchParams.get('expired') === '1' || Boolean(sessionExpired))

  // The notice lives in the address, so the app-wide banner is cleared once this page is showing.
  useEffect(() => { dismissSessionExpired?.() }, [dismissSessionExpired])

  const [mode, setMode] = useState('signin')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const creating = mode === 'register'

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    if (creating && fullName.trim() && !isPersonName(fullName)) {
      setError('Enter your name without numbers or symbols.')
      return
    }
    if (creating && passwordProblem(password)) {
      setError(passwordProblem(password))
      return
    }
    setSubmitting(true)
    try {
      const user = creating
        ? await register(fullName, email, password, remember)
        : await signIn(email, password, remember)
      // Managers start on the order dashboard, employees on the inventory console.
      const staffHome = user.role === 'manager' ? '/manager' : '/inventory'
      navigate(user.role === 'customer' ? next : staffHome)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const switchMode = () => {
    setMode(creating ? 'signin' : 'register')
    setError('')
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col items-center w-full sm:max-w-96 m-auto mt-14 gap-4 text-gray-800">
      <div className="text-3xl">
        <TextContent text1={creating ? 'CREATE' : 'SIGN'} text2={creating ? 'ACCOUNT' : 'IN'} />
      </div>

      {expired && (
        <p className="w-full text-sm bg-amber-50 text-amber-800 px-3 py-2" role="status">Your session ended, so we signed you out. Sign in again to carry on where you were.</p>
      )}

      {creating && (
        <input
          className="w-full px-3 py-2 border border-gray-800"
          type="text"
          placeholder="Full name"
          autoComplete="name"
          maxLength={120}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />
      )}
      <input
        className="w-full px-3 py-2 border border-gray-800"
        type="email"
        placeholder="Email"
        autoComplete="email"
        maxLength={255}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <input
        className="w-full px-3 py-2 border border-gray-800"
        type="password"
        placeholder={creating ? 'Password (at least 8 characters)' : 'Password'}
        autoComplete={creating ? 'new-password' : 'current-password'}
        minLength={creating ? 8 : undefined}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />

      {error && <p className="w-full text-sm text-red-600" role="alert">{error}</p>}

      <label className="w-full flex items-center gap-2 text-sm -mt-2">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Remember me
      </label>

      <div className="w-full flex justify-end text-sm -mt-2">
        <button type="button" onClick={switchMode} className="text-green-600 underline cursor-pointer">
          {creating ? 'Already have an account? Sign in' : 'New here? Create an account'}
        </button>
      </div>

      <p className="w-full text-sm text-gray-600 text-center">
        Ordered as a guest? <Link to="/track-order" className="text-green-600 underline">Track your order</Link>
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="bg-green-600 text-white font-light px-8 py-2 mt-2 active:bg-green-400 disabled:opacity-60"
      >
        {submitting ? 'Please wait...' : creating ? 'Create account' : 'Sign in'}
      </button>
    </form>
  )
}

export default Login
