// The server side of the plugin, as much of it as the client needs to be seen working: it takes the screens
// the device kept and the entries it made, and holds them for this tenant. The timeline that outlives a page,
// the call's own source and the two reading tools are the next slice; this is the shape they are built on.
const MOST = 400

const text = { kind: 'text' }
const count = { kind: 'count' }

export function protocol() {
  // One timeline for each tenant: a screen by its number, an entry in the order it was made.
  const held = new Map()
  const of = tenant => {
    const key = typeof tenant === 'string' ? tenant : JSON.stringify(tenant)
    if (!held.has(key)) held.set(key, { screens: new Map(), entries: [] })
    return held.get(key)
  }

  return {
    contract: {
      name: 'screen-share',
      major: 1,
      operations: {
        keep: {
          effect: 'write',
          limit: 'small',
          body: {
            kind: 'object',
            fields: {
              screen: { rule: count },
              line: { rule: text },
              mediaType: { rule: text },
              picture: { rule: text },
            },
          },
          result: { kind: 'object', fields: { screens: { rule: count } } },
        },
        entry: {
          effect: 'write',
          limit: 'small',
          body: {
            kind: 'object',
            fields: {
              from: { rule: count },
              to: { rule: count },
              level: { rule: text },
              text: { rule: text },
              pictures: {
                rule: {
                  kind: 'array',
                  item: {
                    kind: 'object',
                    fields: { screen: { rule: count }, shows: { rule: text }, picture: { rule: text } },
                  },
                },
              },
            },
          },
          result: { kind: 'object', fields: { entries: { rule: count } } },
        },
        read: {
          effect: 'read',
          limit: 'small',
          body: { kind: 'object', fields: {} },
          result: {
            kind: 'object',
            fields: {
              screens: {
                rule: {
                  kind: 'array',
                  item: {
                    kind: 'object',
                    fields: { screen: { rule: count }, line: { rule: text }, bytes: { rule: count } },
                  },
                },
              },
              entries: {
                rule: {
                  kind: 'array',
                  item: {
                    kind: 'object',
                    fields: {
                      from: { rule: count },
                      to: { rule: count },
                      level: { rule: text },
                      text: { rule: text },
                      pictures: { rule: count },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    handlers: {
      async keep(call, body) {
        const mine = of(call?.tenant)
        mine.screens.set(body.screen, {
          screen: body.screen,
          line: body.line,
          bytes: Math.ceil((body.picture.length * 3) / 4),
        })
        return { outcome: 'succeeded', body: { screens: mine.screens.size } }
      },
      async entry(call, body) {
        const mine = of(call?.tenant)
        mine.entries.push({
          from: body.from,
          to: body.to,
          level: body.level,
          text: body.text,
          pictures: (body.pictures ?? []).length,
        })
        if (mine.entries.length > MOST) mine.entries.splice(0, mine.entries.length - MOST)
        return { outcome: 'succeeded', body: { entries: mine.entries.length } }
      },
      async read(call) {
        const mine = of(call?.tenant)
        return {
          outcome: 'succeeded',
          body: { screens: [...mine.screens.values()], entries: mine.entries.slice(-20) },
        }
      },
    },
  }
}
