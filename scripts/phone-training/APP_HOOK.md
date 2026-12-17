# Live phone view: the hook for App.tsx (for the chat-UI thread)

The phone-use thread did not edit `src/App.tsx`, `src/chat.css` or `src/electron.d.ts`. The main process already sends
`{id, type:'phone-frame', data:{image?, w?, h?, tap?, step?}}` on `chat:event` while a phone task runs
(`electron/main.cjs`, phone branch, `frame:`). `image` is a JPEG data URL, at most 420 px wide, about once a second and
right after each step. An event with `tap` and no `image` moves the pointer to the next tap, before the phone is touched.
The coordinates are in the phone's pixels; `w`/`h` give the size.

1. `src/electron.d.ts`: add a branch to `HermesChatEvent`:

```ts
|{id:string;type:'phone-frame';data:import('./PhoneLive').PhoneFrame}
```

and add `phoneFrame?: import('./PhoneLive').PhoneFrame` to the chat message type that has `plan`.

2. `src/App.tsx`: in the `onChatEvent` handler, next to `if(event.type==='plan'){…}`:

```tsx
if(event.type==='phone-frame'){setMessages(current=>current.map(message=>message.id===event.id?{...message,phoneFrame:event.data}:message));return}
```

3. `src/App.tsx`: import it, and render it just above the `PlanView` of a message (around the line with
`{!!message.plan?.length&&<PlanView …/>}`), with the existing `cancel` for Stop:

```tsx
import {PhoneLive} from './PhoneLive'
{message.phoneFrame&&<PhoneLive frame={message.phoneFrame} running={activeChat===message.id} onStop={()=>void cancel()}/>}
```

If `cancel` lives in `App` and not in the message list component, pass it down the way `onTraining` is passed.
`PhoneLive` carries its own styles, so no CSS changes are needed. Once the task ends it shows the last picture with
“Tugas di HP selesai” and hides the Stop button.
