import { storageSnapshot } from './storageSnapshot'

it('detects overwrites, additions, removals and clearing in the Map-backed storage', () => {
  localStorage.setItem('existing', 'before')
  const before = storageSnapshot()
  expect(before).toEqual({ existing: 'before' })
  localStorage.setItem('existing', 'after')
  expect(storageSnapshot()).not.toEqual(before)
  localStorage.setItem('new', 'value')
  expect(storageSnapshot()).toEqual({ existing: 'after', new: 'value' })
  localStorage.removeItem('existing')
  expect(storageSnapshot()).toEqual({ new: 'value' })
  localStorage.clear()
  expect(storageSnapshot()).toEqual({})
})
