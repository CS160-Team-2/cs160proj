import React from 'react'
import { describe, expect, test, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Login from '../../src/pages/Login'
import { StoreContext } from '../../src/context/StoreContext'

const WARNING = 'Enter your name without numbers or symbols.'

describe('sign-up name', () => {
  const signUp = async (name) => {
    const user = userEvent.setup()
    const register = vi.fn().mockResolvedValue({ role: 'customer' })
    render(
      <StoreContext.Provider value={{ user: null, register, signIn: vi.fn() }}>
        <MemoryRouter><Login /></MemoryRouter>
      </StoreContext.Provider>
    )
    await user.click(screen.getByRole('button', { name: 'New here? Create an account' }))
    await user.type(screen.getByPlaceholderText('Full name'), name)
    await user.type(screen.getByPlaceholderText(/email/i), 'a@example.com')
    await user.type(screen.getByPlaceholderText(/password/i), 'longenough1')
    await user.click(screen.getByRole('button', { name: /create account/i }))
    return register
  }

  test('digits are refused before anything is sent', async () => {
    const register = await signUp('1234')

    expect(screen.getByText(WARNING)).toBeInTheDocument()
    expect(register).not.toHaveBeenCalled()
  })

  test('a name ending in III is accepted', async () => {
    const register = await signUp('Henry Ford III')

    expect(register).toHaveBeenCalled()
  })
})
