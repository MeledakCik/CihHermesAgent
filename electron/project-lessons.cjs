const normalize = value => value.trim().replace(/\s+/g,' ').toLocaleLowerCase('id')

function lessonCommand(text) {
  const teach = /^\s*(?:ajari|ajarkan|latih)\s*(?::\s*|\s+)(.{1,160}?)\s*(?:=>|→)\s*(.{1,600})\s*$/is.exec(text)
    || /^\s*(?:ingat[,:]?\s+)?(?:kalau|jika)\s+(?:aku|saya)\s+(?:bilang|ketik|tulis)\s+([^,\n]{1,160}),\s*(.{1,600})\s*$/is.exec(text)
  if (teach) return { kind:'teach', example:teach[1].trim(), instruction:teach[2].trim() }
  if (/^\s*(?:lihat|daftar|tampilkan)\s+latihan proyek[.!]?\s*$/i.test(text)) return {kind:'list'}
  const remove = /^\s*lupakan latihan\s+(.{1,160})\s*$/is.exec(text)
  return remove ? {kind:'remove', example:remove[1].trim()} : null
}

function findLesson(lessons, prompt) {
  return lessons.find(lesson => normalize(lesson.example) === normalize(prompt))
}
function updateLessons(lessons, command) {
  const next = lessons.filter(item => normalize(item.example) !== normalize(command.example))
  if (command.kind === 'teach') next.unshift({example:command.example, instruction:command.instruction})
  return next.slice(0,40)
}
module.exports = { lessonCommand, findLesson, updateLessons }
