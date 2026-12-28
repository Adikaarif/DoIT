self.addEventListener('push', (event) => {
  const { title, body, tag, date, taskId } = event.data.json()
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: '/icon.png',
      data: { date, taskId },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const { date, taskId } = event.notification.data || {}
      const [client] = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (client) {
        if (date) client.postMessage({ type: 'reminder', date, taskId })
        return client.focus()
      }
      return clients.openWindow(
        date ? '/#reminder=' + encodeURIComponent(date) + '&task=' + encodeURIComponent(taskId) : '/',
      )
    })(),
  )
})
