# Part 09 — Plan

[← Scope](SCOPE.md) · [Parts index](../README.md)

## Step 1 — Shared route guard hook

`lib/useRole.ts` (or inline): 

```ts
export function useRole(role: Role): Session | null {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    const s = getSession();
    if (!s || s.persona.role !== role) { router.replace('/'); return; }
    setSession(s);
  }, [role, router]);
  return session;
}
```

- Pages render loading state while `session === null` (avoid flashing protected content). Note the redirect effect runs once after mount; if the session is null after the effect the page stays blank — fine since navigation happens.

## Step 2 — Shelter page (`app/shelter/page.tsx`)

```tsx
'use client';
const session = useRole('SHELTER');
// once session: const poll = usePoll(t => getShelter(t).then(r => r.data), [session?.token]);
```

State: `banner`, `notice`, `savingNeedId: string | null`, `sendingReceiptFor: string | null`.

Structure:

- `<AppShell title="Shelter" revision={data.revision} asOf={poll.lastUpdatedAt ?? ''} persona={session.persona}>`
  - include `<DemoBanner/>` (AppShell already renders it; don't duplicate).
- Banners: `ErrorBanner` if poll.error; `ConflictBanner` for banner; success notice.
- Needs section: map `data.needs` → `<NeedCard key={needId} need={need} onSave={...}/>`.
  - `NeedCard` local state: `requested` string, `urgent` boolean, initialized from `need`; reset when `need.version` changes (useEffect `[need.version]`). Local dirty indicator optional.
  - Save disabled when pending or `requested` not an integer 0..10000 (`Number.isInteger(n) && n >= 0 && n <= 10000`).
  - On save:
    ```ts
    const res = await patchNeed(token, need.needId, { requested: Number(requested), urgent, expectedVersion: need.version });
    await poll.refresh();
    setNotice(`Actionable ${res.data.impact.previousActionable} → ${res.data.impact.newActionable}. ${res.data.impact.note}`);
    if (res.data.overCommitted) setBanner({tone:'conflict', message:'Requested is below delivered + committed. Nothing was removed automatically; the coordinator must review cancellations.'});
    ```
    - `VERSION_CONFLICT` → refresh, conflict banner.
    - other `ApiError` → inline card error.
- Incoming tasks section: map `data.tasks` → `<TaskCard task={task} token={token} onRefresh={poll.refresh} notify={...}/>`.
  - `TaskCard` renders summary line + conditional `ReceiveForm`.
  - `ReceiveForm` is its own component keyed by `${task.taskId}:${task.version}` so it remounts (new `requestId`) whenever task version changes:
    ```ts
    const outstanding = task.quantity - task.receivedQty;
    const [requestId] = useState(() => crypto.randomUUID());
    const [qty, setQty] = useState(String(outstanding));
    const [remaining, setRemaining] = useState<'yes'|'no'|''>('');
    ```
    - Validate: `n = Number(qty)` integer, `0 <= n <= outstanding`, `remaining !== ''`.
    - Submit `receiveTask(token, task.taskId, { receivedQuantity: n, remainingExpected: remaining === 'yes', expectedVersion: task.version, requestId })`.
    - Success:
      ```ts
      await onRefresh();
      const t = res.data.task;
      notify('ok', t.unresolvedQty > 0 && t.remainingExpected === false
        ? `${t.receivedQty} delivered, ${t.unresolvedQty} unresolved custody. The coordinator must resolve them; your unmet need reopens for ${t.unresolvedQty}.`
        : t.unresolvedQty > 0
          ? `${res.data.task.receivedQty - task.receivedQty} received; ${t.unresolvedQty} still expected and still committed.`
          : `Receipt confirmed — ${t.receivedQty} delivered.`);
      ```
      (For partial with flag true and r=0, wording still true: "0 received; X still expected".)
    - `DUPLICATE_REQUEST`: `await onRefresh(); notify('conflict', 'That receipt was already recorded. Refreshed.');`
    - `VERSION_CONFLICT` / `INVALID_TRANSITION`: `await onRefresh(); notify('conflict', err.message);`
    - `400`/other: `setInlineError(err.message)` keep form open (requestId kept; safe to retry).
    - `remaining` radio group: name unique per task `remaining-${task.taskId}`; help text under each option.
    - Labels: `htmlFor={`received-${task.taskId}`}` = "Received quantity of {quantity}".
  - Non-receivable states render the read-only lines from SCOPE (`PARTIALLY_RECEIVED` + `remainingExpected === false` + `unresolvedQty > 0` → unresolved custody line with "Contact your coordinator" plain text; `OPEN` "Waiting for a volunteer"; `CLAIMED` "Claimed by {claimedByName} — not yet picked up"; `DELIVERED`; `CANCELLED`).
- Explanation section `<ExplanationBlock explanation={data.explanation} needs={data.needs} revision={data.revision}/>`:
  - `null` → "No plan has been proposed yet."
  - stale label when `explanation.stale`; else label `Plan ${effectiveStatus} · revision ${inputRevision}`.
  - Rows: for each row, find matching live need by `(shelterId, sku)` (or `needId = shelterId + '__' + sku`) to get current numbers; sentence + live numbers line; reason codes small text.
  - Policy footnote.
- Keep content `max-w-xl mx-auto` or single column inside AppShell. Check `AppShell` width props allow this.

## Step 3 — Volunteer page (`app/tasks/page.tsx`)

```tsx
const session = useRole('VOLUNTEER');
const poll = usePoll(t => getVolunteerTasks(t).then(r => r.data), [session?.token]);
```

State: `banner`, `notice`, `pendingTaskId: string | null`.

- `<AppShell title="Volunteer tasks" revision={data.revision} asOf={...} persona={session.persona}>`.
- Banners as above.
- **Available bundles**:
  - If `data.open.length === 0`: EmptyState text.
  - Cards: route line `{pointName} → {shelterName}`, `{quantity} {SKU_LABEL[sku]}`, `{distanceKm != null ? `${distanceKm} km (one-way est.)` : ''}`, Claim button.
  - Claim handler:
    ```ts
    setPending(task.taskId);
    try {
      await claimTask(token, task.taskId, { expectedVersion: task.version });
      await poll.refresh();
      setNotice('Bundle claimed — pick it up and confirm pickup.');
    } catch (e) {
      if (isApiError(e) && e.code === 'TASK_ALREADY_CLAIMED') {
        await poll.refresh();
        setBanner({ tone: 'conflict', message: 'Another volunteer just claimed this bundle. The list has been refreshed.' });
      } else if (isApiError(e) && (e.code === 'VERSION_CONFLICT' || e.code === 'INVALID_TRANSITION')) {
        await poll.refresh(); setBanner({ tone: 'conflict', message: e.message });
      } else { setBanner({ tone: 'error', message: messageOf(e) }); }
    } finally { setPending(null); }
    ```
- **My tasks**:
  - `data.mine.map(task => <MineCard .../>)`.
  - `CLAIMED` → pickup button: `pickupTask(token, task.taskId, {expectedVersion: task.version})`; success refresh + notice "Picked up — the shelter confirms receipt."; conflicts as above (banner + refresh).
  - Other states: read-only lines from SCOPE.
- Both lists should update on poll: when a claim happens in another tab, the open card disappears and a notice may not appear — acceptable (silent refresh). Optionally if a card being clicked is already gone → server returns TASK_ALREADY_CLAIMED and we show the banner.

## Step 4 — Styling / responsive details

- Cards: `rounded-lg border border-[--line] bg-white p-4 space-y-2 shadow-sm`.
- Primary button: `min-h-11 px-4 rounded-md bg-[--accent] text-white font-medium disabled:opacity-50` (44px min height).
- Inputs: `min-h-11 text-base w-full rounded-md border px-3` (font-size ≥ 16px).
- State badges: reuse `StatusBadge` from Part 07; label via `TASK_STATE_LABEL`.
- Focus: global `:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }` in `globals.css`.
- Progress/loading: small text "Loading…" rows; never blank screen without message.
- Both pages single column; on ≥ `md`, can be `max-w-2xl`.

## Step 5 — Manual verification (two-tab demo)

Script for local verification (see SCOPE list). Efficient setup:

1. `pnpm reset:local` then `pnpm dev:api` and `pnpm dev:web`.
2. Tab A: coordinator → generate + approve all-SKU plan.
3. Tab B: `vol-1` → `/tasks`; Tab C (another browser profile or curl): claim same Oak bundle concurrently. Confirm one success + one conflict banner.
4. Winner confirms pickup.
5. Tab D: `shelter-c-op` → raise blankets to 130 + urgent → Check board in Tab A after poll: draft stale if a draft exists.
6. Tab E: `shelter-a-op` → partial receipt 35/40, No → check task/need and explanation block.
7. Tab A: Resolve RETURNED from board (Part 08) → Tab E poll shows stock/need updated (no new task action).
8. DevTools network on `/shelter` response: no `shelter-b`/`shelter-c` data inside `/shelter` payload (the tab's own session only).
9. Device toolbar 360×800 on both pages; keyboard-only run.
10. Build check:
    ```bash
    pnpm --filter @grace/web typecheck
    pnpm --filter @grace/web build   # out/shelter/index.html, out/tasks/index.html exist
    git add -A && git commit -m "feat(web): shelter needs/receipt flow and volunteer claim/pickup flow"
    ```

## Pitfalls

- **Remounting the receipt form:** keying `ReceiveForm` by `task.version` resets `requestId`, inputs and radio. That's what you want after a successful/partial receipt; don't keep a stale `requestId` after task version changes.
- **DUPLICATE_REQUEST banner vs success:** if a previous submit actually committed but the response was lost, retrying yields DUPLICATE_REQUEST; after refresh the task shows the result — don't alarm the user with "error"; message says "already recorded. Refreshed." and board/need show the numbers.
- **`mine` list on `/tasks`:** only tasks claimed by this volunteer (`claimedBy === sub`) come from the server; still, don't display other volunteers' names anywhere except `claimedByName` on a task the user claimed (it will be the user's own name) — for your own claimed task it's harmless.
- **Session storage per tab:** two tabs share sessionStorage in the same browser tab context? `sessionStorage` is per-tab (copy on duplicate tab in some browsers). Use separate tabs opened fresh or separate private window to simulate two volunteers; but the URL `/` sign-in lets you switch personas, so a single app can only hold one session per tab.
- **Static export routing:** `trailingSlash: true` means `router.push('/tasks')` works in dev; Amplify serves `tasks/index.html`. Test via `pnpm dev:web` and later deployed URL.
- **No `window` at module scope:** `getSession()` is called only inside effects/handlers.
- **Over-committed copy:** exactly "nothing was removed automatically" — do not imply the system cancels tasks on need change.
- **Don't treat `remainingExpected === null` as false:** receipt form eligibility: state PICKED_UP OR (state PARTIALLY_RECEIVED && remainingExpected === true).
