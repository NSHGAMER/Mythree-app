import { describe, expect, it } from 'vitest'
import { homeAfterLogin } from './Guards'

describe('homeAfterLogin – where the login page sends a signed-in user', () => {
  it('admins always go to the Admin Dashboard, or the admin page they asked for', () => {
    expect(homeAfterLogin(true)).toBe('/admin')
    expect(homeAfterLogin(true, '/app')).toBe('/admin')
    expect(homeAfterLogin(true, '/app/learn')).toBe('/admin')
    expect(homeAfterLogin(true, '/admin/programmes')).toBe('/admin/programmes')
  })
  it('members go back to the page they asked for, never to admin pages', () => {
    expect(homeAfterLogin(false)).toBe('/app')
    expect(homeAfterLogin(false, '/app/learn')).toBe('/app/learn')
    expect(homeAfterLogin(false, '/admin')).toBe('/app')
    expect(homeAfterLogin(false, '/login')).toBe('/app')
  })
})
