import { expect, test, type Page } from '@playwright/test'
import { io } from 'socket.io-client'

const password = 'Samewave-test-581!'

async function register(page: Page, name: string, email: string) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Create an account' }).click()
  await page.getByLabel('Display name').fill(name)
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeVisible()
}

async function live(page: Page) {
  await expect(page.getByText('Connecting to live chat…')).toBeHidden()
  await expect(page.getByText('Live chat is offline.')).toBeHidden()
}

test('two browsers can join, chat, confirm receipts, and catch up after a reload', async ({ browser, baseURL }, info) => {
  test.skip(process.env.E2E_WRITE !== '1', 'Run explicitly against a disposable test database with E2E_WRITE=1.')
  const suffix = Date.now()
  const a = await browser.newContext({ baseURL, colorScheme: 'light' })
  const b = await browser.newContext({ baseURL, colorScheme: 'dark' })
  const alice = await a.newPage()
  const bob = await b.newPage()
  const frontendErrors: string[] = []
  for (const page of [alice, bob]) page.on('pageerror', (error) => frontendErrors.push(error.message))
  const roomName = 'Studio notes'
  const averyEmail = `samewave-avery-${suffix}@example.com`
  const greeting = 'I’ve uploaded the latest sketches. The blue version is ready for review.'
  const reply = 'I’ll take a look this afternoon and send a few notes.'

  try {
    await register(alice, 'Avery Stone', averyEmail)
    await expect(alice.getByRole('heading', { name: 'Make space for conversation.' })).toBeVisible()
    await alice.screenshot({ path: info.outputPath('workspace-empty.png') })
    await alice.getByRole('button', { name: 'Create a room', exact: true }).last().click()
    await alice.getByLabel('Room name').fill(roomName)
    await alice.getByRole('button', { name: 'Create room', exact: true }).click()
    await expect(alice.getByRole('heading', { name: roomName, exact: true })).toBeVisible()
    await live(alice)
    const id = (await alice.locator('.header-title p').textContent())!.replace('Room #', '')
    const invitation = new URL(`/?room=${id}`, baseURL).href
    await expect(alice.getByRole('button', { name: 'Your account', exact: true })).toHaveCount(1)
    await expect(alice.getByText('Account settings', { exact: true })).toBeHidden()
    await alice.getByRole('button', { name: 'Room details' }).click()
    const details = alice.getByRole('dialog', { name: 'Room details' })
    await expect(details.getByLabel('Invite link')).toHaveValue(invitation)
    await expect(details.getByRole('link', { name: 'Share on WhatsApp' })).toHaveAttribute('href',
      `https://wa.me/?text=${encodeURIComponent(`Join ${roomName} on Samewave: ${invitation}`)}`)
    await a.grantPermissions(['clipboard-read', 'clipboard-write'])
    await details.getByRole('button', { name: 'Copy link' }).click()
    await expect(details.getByRole('button', { name: 'Link copied' })).toBeVisible()
    expect(await alice.evaluate(() => navigator.clipboard.readText())).toBe(invitation)
    await alice.screenshot({ path: info.outputPath('room-invite.png'), animations: 'disabled' })
    await details.getByRole('button', { name: 'Close dialog' }).click()

    const jordanEmail = `samewave-jordan-${suffix}@example.com`
    await register(bob, 'Jordan Reed', jordanEmail)
    const jordanLogin = await bob.request.post('/api/auth/login', { data: { email: jordanEmail, password } })
    const { accessToken } = await jordanLogin.json()
    const rosterUrl = `/api/rooms/${id}/members`
    const rosterHeaders = { Authorization: `Bearer ${accessToken}` }
    expect((await bob.request.get(rosterUrl, { headers: rosterHeaders })).status()).toBe(403)
    await bob.goto(invitation)
    const join = bob.getByRole('dialog', { name: 'Join a room' })
    await expect(join.getByRole('textbox')).toHaveValue(id)
    await join.getByRole('button', { name: 'Join room', exact: true }).click()
    await expect(bob.getByRole('heading', { name: roomName, exact: true })).toBeVisible()
    await live(bob)

    await alice.getByRole('button', { name: 'Room details' }).click()
    await details.getByRole('button', { name: 'View members' }).click()
    const members = alice.getByRole('dialog', { name: 'Group members' })
    await expect(members.getByRole('listitem')).toHaveCount(2)
    await expect(members.getByRole('listitem').filter({ hasText: 'Avery Stone (you)' })).toContainText('Creator')
    await expect(members.getByText('Jordan Reed', { exact: true })).toBeVisible()
    await expect(members.getByText('2 members', { exact: true })).toBeVisible()
    await alice.screenshot({ path: info.outputPath('group-members.png'), animations: 'disabled' })
    await members.getByRole('button', { name: 'Back to room details' }).click()
    await expect(details).toBeVisible()
    await details.getByRole('button', { name: 'Close dialog' }).click()

    await alice.getByRole('textbox', { name: 'Message', exact: true }).fill(greeting)
    await expect(bob.getByText('Avery Stone is typing…')).toBeVisible()
    await bob.getByRole('button', { name: 'Find in conversation' }).click()
    await alice.getByRole('button', { name: 'Send message' }).click()
    await expect(bob.getByRole('region', { name: /conversation in/i }).getByText(greeting, { exact: true })).toBeVisible()
    await expect(alice.getByRole('img', { name: 'Delivered to 1' })).toBeVisible()
    await bob.bringToFront()
    await bob.getByRole('button', { name: 'Close message search' }).click()
    await expect(alice.getByRole('img', { name: 'Seen by 1' })).toBeVisible()

    await bob.getByRole('textbox', { name: 'Message', exact: true }).fill(reply)
    await bob.getByRole('textbox', { name: 'Message', exact: true }).press('Enter')
    const conversation = alice.getByRole('region', { name: /conversation in/i })
    await expect(conversation.getByText(reply, { exact: true })).toBeVisible()
    await alice.screenshot({ path: info.outputPath('conversation-light.png'), animations: 'disabled' })
    await bob.screenshot({ path: info.outputPath('conversation-dark.png'), animations: 'disabled' })

    await alice.getByRole('button', { name: 'Find in conversation' }).click()
    await alice.getByLabel('Search loaded messages').fill('latest sketches')
    await expect(alice.getByText('1 found')).toBeVisible()
    await expect(conversation.getByText(reply, { exact: true })).toBeHidden()
    await alice.reload()
    await expect(conversation.getByText(reply, { exact: true })).toBeVisible()
    await live(alice)

    await alice.route('**/socket.io/**', (route) => route.abort())
    await alice.getByRole('textbox', { name: 'Message', exact: true }).fill('Draft through a disconnect')
    await expect(alice.getByText('Live chat is offline.')).toBeVisible({ timeout: 12_000 })
    await expect(alice.getByRole('button', { name: 'Send message' })).toBeDisabled()
    await alice.unroute('**/socket.io/**')
    await alice.getByRole('button', { name: 'Reconnect' }).click()
    await expect(alice.getByRole('button', { name: 'Send message' })).toBeEnabled()
    await expect(alice.getByRole('textbox', { name: 'Message', exact: true })).toHaveValue('Draft through a disconnect')

    await bob.getByRole('button', { name: 'Create a room', exact: true }).click()
    await bob.getByLabel('Room name').fill('Break room')
    await bob.getByRole('button', { name: 'Create room', exact: true }).click()
    await expect(bob.getByRole('heading', { name: 'Break room', exact: true })).toBeVisible()
    await live(bob)
    const backgroundMessage = 'The first review is ready.'
    await alice.getByRole('textbox', { name: 'Message', exact: true }).fill(backgroundMessage)
    await alice.getByRole('button', { name: 'Send message' }).click()
    await bob.getByRole('button', { name: 'Activity', exact: true }).click()
    const unreadMessage = bob.getByRole('button', { name: /Avery Stone: The first review is ready/ })
    await expect(unreadMessage).toBeVisible({ timeout: 12_000 })
    await unreadMessage.click()
    await expect(bob.getByRole('heading', { name: roomName, exact: true })).toBeVisible()

    await bob.setViewportSize({ width: 390, height: 844 })
    await bob.getByRole('button', { name: 'Back to rooms' }).click()
    await expect(bob.getByRole('complementary', { name: 'Rooms list' })).toBeVisible()
    await bob.getByRole('button', { name: /Studio notes/ }).click()
    await expect(bob.getByRole('textbox', { name: 'Message', exact: true })).toBeVisible()
    expect(await bob.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
    await bob.screenshot({ path: info.outputPath('conversation-mobile.png'), animations: 'disabled' })
    await bob.getByRole('button', { name: 'Activity', exact: true }).click()
    await expect(bob.getByRole('heading', { name: 'Activity', exact: true })).toBeVisible()
    await expect(bob.getByRole('button', { name: /Avery Stone: I’ve uploaded/ })).toBeVisible()

    await bob.getByRole('button', { name: 'People', exact: true }).click()
    await bob.getByLabel('Filter people').fill(averyEmail)
    await bob.getByRole('button', { name: `Avery Stone ${averyEmail}`, exact: true }).click()
    await expect(bob.getByRole('dialog', { name: 'Profile' })).toContainText('Avery Stone')
    await bob.getByRole('button', { name: 'Close dialog' }).click()
    await bob.getByRole('button', { name: 'Rooms', exact: true }).click()
    await bob.getByRole('button', { name: /Studio notes/ }).click()
    await bob.getByRole('button', { name: 'Room details' }).click()
    await bob.getByRole('button', { name: 'Leave room', exact: true }).click()
    await bob.getByRole('dialog').getByRole('button', { name: 'Leave room', exact: true }).click()
    await expect(bob.getByRole('button', { name: /Studio notes/ })).toBeHidden()
    await expect(bob.getByRole('button', { name: /Break room/ })).toBeVisible()
    expect((await bob.request.get(rosterUrl, { headers: rosterHeaders })).status()).toBe(403)
    await alice.getByRole('button', { name: 'Room details' }).click()
    await details.getByRole('button', { name: 'View members' }).click()
    await expect(members.getByRole('listitem')).toHaveCount(1)
    await expect(members.getByText('1 member', { exact: true })).toBeVisible()
    await bob.getByRole('button', { name: 'Your account', exact: true }).click()
    await bob.getByRole('button', { name: 'Sign out', exact: true }).click()
    await expect(bob.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
    await bob.getByLabel('Email address').fill(jordanEmail)
    await bob.getByLabel('Password', { exact: true }).fill(password)
    await bob.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(bob.getByRole('button', { name: /Break room/ })).toBeVisible()
    expect(frontendErrors).toEqual([])
  } finally {
    await a.close()
    await b.close()
  }
})

test('direct chats are reusable and visible only to the two participants', async ({ browser, baseURL }, info) => {
  test.skip(process.env.E2E_WRITE !== '1', 'Run explicitly against a disposable test database with E2E_WRITE=1.')
  const suffix = Date.now()
  const names = ['Morgan Lee', 'Casey Ray', 'Taylor Ellis']
  const addresses = names.map((_, index) => `samewave-direct-${suffix}-${index}@example.com`)
  const contexts = await Promise.all(names.map(() => browser.newContext({ baseURL })))
  const [morgan, casey, taylor] = await Promise.all(contexts.map((context) => context.newPage()))

  try {
    await register(morgan, names[0], addresses[0])
    await register(casey, names[1], addresses[1])
    await register(taylor, names[2], addresses[2])
    await live(casey)
    await morgan.getByRole('button', { name: 'People', exact: true }).click()
    await morgan.getByLabel('Filter people').fill(addresses[1])
    await morgan.getByRole('button', { name: `${names[1]} ${addresses[1]}`, exact: true }).click()
    await morgan.getByRole('dialog', { name: 'Profile' }).getByRole('button', { name: 'Message', exact: true }).click()
    await expect(morgan.getByRole('heading', { name: names[1], exact: true })).toBeVisible()
    await expect(casey.getByRole('button', { name: /Morgan Lee Direct message/ })).toBeVisible()
    await morgan.getByRole('textbox', { name: 'Message', exact: true }).fill('This message belongs to our direct chat.')
    await morgan.getByRole('button', { name: 'Send message' }).click()
    await casey.getByRole('button', { name: 'Activity', exact: true }).click()
    await casey.getByRole('button', { name: /Morgan Lee: This message belongs to our direct chat/ }).click()
    await expect(casey.getByRole('region', { name: 'Conversation with Morgan Lee' })).toContainText('This message belongs to our direct chat.')
    await casey.bringToFront()
    await expect(morgan.getByRole('img', { name: 'Seen by 1' })).toBeVisible()
    await casey.screenshot({ path: info.outputPath('direct-chat.png'), animations: 'disabled' })
    await casey.getByRole('button', { name: 'Conversation details' }).click()
    await expect(casey.getByRole('dialog')).toContainText('Private conversation')
    await expect(casey.getByLabel('Invite link')).toBeHidden()
    await casey.getByRole('button', { name: 'Close dialog' }).click()

    const login = async (page: Page, email: string) => {
      const response = await page.request.post('/api/auth/login', { data: { email, password } })
      expect(response.ok()).toBe(true)
      const session = await response.json()
      return { id: session.user.id, authorization: `Bearer ${session.accessToken}`, token: session.accessToken }
    }
    const [sender, recipient, outsider] = await Promise.all([
      login(morgan, addresses[0]), login(casey, addresses[1]), login(taylor, addresses[2]),
    ])
    const otherPair = await Promise.all([
      morgan.request.post(`/api/rooms/direct/${outsider.id}`, { headers: { Authorization: sender.authorization } }),
      taylor.request.post(`/api/rooms/direct/${sender.id}`, { headers: { Authorization: outsider.authorization } }),
    ])
    expect(otherPair.map((response) => response.status()).sort()).toEqual([200, 201])
    const reused = await Promise.all(otherPair.map((response) => response.json()))
    expect(reused[0].roomId).toBe(reused[1].roomId)
    const previous = await casey.request.post(`/api/rooms/direct/${sender.id}`, { headers: { Authorization: recipient.authorization } })
    expect(previous.status()).toBe(200)
    const { roomId } = await previous.json()
    for (const path of [`/api/rooms/${roomId}/join`, `/api/rooms/${roomId}/messages`]) {
      const response = await taylor.request.post(path, { headers: { Authorization: outsider.authorization }, data: { content: 'Access check' } })
      expect(response.status()).toBe(403)
    }
    const history = await taylor.request.get(`/api/rooms/${roomId}/messages`, { headers: { Authorization: outsider.authorization } })
    expect(history.status()).toBe(403)
    const rooms = await taylor.request.get('/api/rooms', { headers: { Authorization: outsider.authorization } })
    expect((await rooms.json()).rooms.map((item: { id: number }) => item.id)).not.toContain(roomId)

    const socket = io(baseURL!, { transports: ['polling'], extraHeaders: { Authorization: outsider.token } })
    try {
      const denied = await socket.timeout(5000).emitWithAck('join-room', roomId)
      expect(denied.ok).toBe(false)
    } finally {
      socket.disconnect()
    }
  } finally {
    await Promise.all(contexts.map((context) => context.close()))
  }
})

test('auth layouts, theme, and mobile form fit', async ({ page }, info) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Good to have you back.' })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: info.outputPath('auth-desktop.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 820, height: 980 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(820)
  await page.screenshot({ path: info.outputPath('auth-tablet.png'), animations: 'disabled' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await page.getByRole('button', { name: 'Create an account' }).click()
  await expect(page.getByRole('heading', { name: 'Find your people.' })).toBeVisible()
  await expect(page.getByLabel('Display name')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.screenshot({ path: info.outputPath('auth-mobile.png') })
})
