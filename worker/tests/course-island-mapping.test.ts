import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanCourseName, islandName, mergeCatalogCourses, type CatalogCourse } from '../../src/services/courseCatalog'
import { INITIAL_SUBJECT_ISLANDS } from '../../src/data/archipelagoData'

const courseA: CatalogCourse = {
  id: 'course-from-upload-a',
  name: 'Jay L Devore split 11',
  chapters: [
    { id: 'chapter-a1', title: 'Probability Foundations', summary: 'Source pages 1-20', order: 0 },
    { id: 'chapter-a2', title: 'Random Variables', summary: 'Source pages 21-44', order: 1 },
  ],
}

const courseB: CatalogCourse = {
  id: 'course-from-upload-b',
  name: 'Linear Algebra Notes',
  chapters: [{ id: 'chapter-b1', title: 'Vector Spaces', summary: 'Source pages 1-12', order: 0 }],
}

test('Create buildings attaches a new upload to its own course id, not Econometrics', () => {
  const merged = mergeCatalogCourses(INITIAL_SUBJECT_ISLANDS, [courseA])
  const econometricsBefore = INITIAL_SUBJECT_ISLANDS.find((island) => island.id === 'econometrics')!
  const econometricsAfter = merged.find((island) => island.id === 'econometrics')!
  assert.equal(econometricsAfter.chapters.length, econometricsBefore.chapters.length)
  assert.ok(!econometricsAfter.chapters.some((chapter) => chapter.id.startsWith('chapter-a')))

  const created = merged.find((island) => island.id === courseA.id)
  assert.ok(created, 'a new island must be created for the uploaded course id')
  assert.equal(created.name, 'Jay L Devore split 11 Island')
  assert.deepEqual(created.chapters.map((chapter) => chapter.id), ['chapter-a1', 'chapter-a2'])
  assert.ok(created.chapters.every((chapter) => chapter.subjectId === courseA.id))
})

test('A second subject never replaces or duplicates the first subject', () => {
  const first = mergeCatalogCourses(INITIAL_SUBJECT_ISLANDS, [courseA])
  const second = mergeCatalogCourses(first, [courseB])
  assert.equal(second.find((island) => island.id === courseA.id)?.chapters.length, 2)
  const b = second.find((island) => island.id === courseB.id)
  assert.ok(b)
  assert.deepEqual(b.chapters.map((chapter) => chapter.id), ['chapter-b1'])
  assert.ok(b.chapters.every((chapter) => chapter.subjectId === courseB.id))
  assert.ok(!second.find((island) => island.id === courseA.id)?.chapters.some((chapter) => chapter.id === 'chapter-b1'))
})

test('Refreshing the catalog updates the same island without duplicate chapters', () => {
  const first = mergeCatalogCourses(INITIAL_SUBJECT_ISLANDS, [courseA])
  const refreshed = mergeCatalogCourses(first, [{
    ...courseA,
    chapters: [
      { ...courseA.chapters[0], progress: { recallScore: 84, teachBackScore: null, applicationScore: null, openRevision: null }, building: { architecture: 'library', localPosition: [-4.8, 0, 0], state: 'under_construction', stage: 2, revisionPriority: 15, needsRevision: false, recommendedActivity: 'Continue with the next learning activity.' } },
      courseA.chapters[1],
    ],
  }])
  const island = refreshed.find((item) => item.id === courseA.id)!
  assert.equal(island.chapters.length, 2)
  assert.equal(island.chapters[0].recallScore, 84)
  assert.equal(island.chapters[0].state, 'under_construction')
  assert.equal(island.chapters[0].subjectId, courseA.id)
  assert.equal(refreshed.filter((item) => item.id === courseA.id).length, 1)
})

test('Course names match the Worker cleaning rule', () => {
  assert.equal(cleanCourseName('Jay L Devore split 11.pdf'), 'Jay L Devore split 11')
  assert.equal(islandName('Jay L Devore split 11'), 'Jay L Devore split 11 Island')
  assert.equal(islandName('Econometrics Island'), 'Econometrics Island')
})
