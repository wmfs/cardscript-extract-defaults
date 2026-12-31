/* eslint-env mocha */

const extractDefaults = require('./../lib/')
const chai = require('chai')
const expect = chai.expect
const { simple, complex, kitchenSink, cardList } = require('@wmfs/cardscript-examples')

describe('Run some Cardscript default-extracting tests', function () {
  it('should extract no defaults from some simple example', async function () {
    const result = await extractDefaults(simple)
    expect(result).to.eql(
      {
        rootView: {
          $CARD_DATA_HAS_CHANGED: false,
          $GEOLOCATION: null,
          name: null
        },
        cardLists: {}
      }
    )
  })

  it('should extract some defaults from complex example', async function () {
    const result = await extractDefaults(complex)
    expect(result).to.eql(
      {
        cardLists: {},
        rootView: {
          $CARD_DATA_HAS_CHANGED: false,
          $GEOLOCATION: null,
          base: 'TOMATO',
          deliveryOrCollection: 'COLLECT',
          dietaryReq: [],
          dietaryReqOther: null,
          name: null,
          hot: false,
          howHot: null,
          phoneNumber: null,
          primaryFlavour: null,
          savouryOrSweet: null,
          secondaryFlavour: null,
          size: 'M',
          sprinkles: false,
          toppings: []
        }
      }
    )
  })

  it('should extract some defaults from kitchen sink example', async function () {
    const result = await extractDefaults(kitchenSink)
    expect(result).to.eql({
      rootView: {
        $CARD_DATA_HAS_CHANGED: false,
        $GEOLOCATION: null,
        cardList: [],
        cardListNonEditable: [],
        toggle: false,
        tabSetTabSet: 'tab-0',
        tabSetTabSetShowWhens: [
          undefined,
          undefined
        ],
        choice: 'CHOICE_1',
        choiceMulti: ['CHOICE_1', 'CHOICE_2'],
        choiceWithTitle: 'CHOICE_1',
        date: null,
        dateTime: null,
        dateTimeSeconds: null,
        email: null,
        slider: 3,
        tableWithMultiSelectionSelected: [],
        tableWithSingleSelectionSelected: [],
        text: null,
        textMultiline: 'isMultiline: true',
        time: null,
        textEditor: 'editor: true',
        inputSignatureOpenModal: false,
        inputTelephoneNumber: null,
        listMultiSelection: [],
        listSingleSelection: {},
        markdownTextBlockCompiledMarkdown: '<h2 id="markdown">Markdown</h2>\n<blockquote>\n<p>This is some markdown text</p>\n</blockquote>\n<h2 id="heading">Heading</h2>\n<p>Some text here...</p>\n<ul>\n<li>one</li>\n<li>two</li>\n<li>three</li>\n</ul>\n',
        name: null,
        number: null,
        numberWithMinMax: null,
        treeMulti: [
          {
            children: [
              {
                label: 'Car',
                value: 'CAR'
              },
              {
                label: 'Train',
                value: 'TRAIN'
              },
              {
                label: 'Bus',
                value: 'BUS'
              }
            ],
            label: 'Vehicle'
          },
          {
            children: [
              {
                label: 'House',
                value: 'HOUSE'
              },
              {
                label: 'Flat',
                value: 'FLAT'
              }
            ],
            label: 'Building'
          }
        ],
        treeMultiSelected: [],
        treeSimple: [
          {
            children: [
              {
                label: 'Car'
              },
              {
                label: 'Train'
              },
              {
                label: 'Bus'
              }
            ],
            label: 'Vehicle'
          },
          {
            children: [
              {
                label: 'House'
              },
              {
                label: 'Flat'
              }
            ],
            label: 'Building'
          }
        ],
        treeSingle: [
          {
            children: [
              {
                label: 'Car',
                value: 'CAR'
              },
              {
                label: 'Train',
                value: 'TRAIN'
              },
              {
                label: 'Bus',
                value: 'BUS'
              }
            ],
            label: 'Vehicle'
          },
          {
            children: [
              {
                label: 'House',
                value: 'HOUSE'
              },
              {
                label: 'Flat',
                value: 'FLAT'
              }
            ],
            label: 'Building'
          }
        ],
        treeSingleSelected: {}
      },
      cardLists: {
        cardList: {
          opinion: 'Amazing!'
        },
        cardListNonEditable: {}
      }
    })
  })

  xit('should extract some defaults from cardList example', async function () {
    const result = await extractDefaults(cardList)
    expect(result).to.eql({
      rootView: {
        starters: [],
        pizzas: []
      },
      cardLists: {
        starters: {
          starterQuantity: 2,
          starterType: 'WEDGES'
        },
        pizzas: {
          pizzaQuantity: 1,
          dips: [],
          pizzaType: 'HAWAIIAN'
        },
        dips: {
          dipQuantity: 3,
          dipType: 'BBQ'
        }
      }
    })
  })
})

describe('Plugin element defaults', () => {
  const KEY = Symbol.for('wmfs.cardscript.plugins')

  before(() => {
    globalThis[KEY] = globalThis[KEY] || { elements: new Map(), version: 0 }
    globalThis[KEY].elements.set('Test.Widget', {
      type: 'Test.Widget',
      plugin: 'test',
      schema: {},
      builder: () => '',
      defaults: element => ({ [element.id]: null, [`${element.id}Open`]: false })
    })
  })
  after(() => globalThis[KEY].elements.delete('Test.Widget'))

  it('uses the plugin defaults, which can cover several data keys', async () => {
    const result = await extractDefaults({ type: 'AdaptiveCard', body: [{ type: 'Test.Widget', id: 'w', value: 'ignored' }] })
    expect(result.rootView.w).to.equal(null)
    expect(result.rootView.wOpen).to.equal(false)
  })
})

describe('Lookup defaults (sc-35263)', () => {
  const lookup = { type: 'Action.Execute', id: 'people', stateMachineName: 'a_1_0', ctxPaths: { results: 'rows', totalHits: 'count' }, resultsPerPage: 10 }
  const state = {
    results: [],
    summary: { totalHits: 0 },
    pagination: { page: 1, offset: 0, limit: 10, totalPages: 0 },
    loading: false,
    searched: false
  }

  it('a lookup in the body starts with no results on page 1', async () => {
    const result = await extractDefaults({ type: 'AdaptiveCard', body: [{ type: 'ColumnSet', columns: [{ type: 'Column', items: [lookup] }] }] })
    expect(result.rootView.people).to.eql(state)
  })

  it('a lookup in an ActionSet or the card actions too', async () => {
    const inSet = await extractDefaults({ type: 'AdaptiveCard', body: [{ type: 'ActionSet', actions: [lookup] }] })
    const inActions = await extractDefaults({ type: 'AdaptiveCard', body: [], actions: [lookup] })
    expect(inSet.rootView.people).to.eql(state)
    expect(inActions.rootView.people).to.eql(state)
  })

  it('an Action.Execute without ctxPaths has no state', async () => {
    const result = await extractDefaults({ type: 'AdaptiveCard', body: [{ type: 'ActionSet', actions: [{ type: 'Action.Execute', id: 'plain', stateMachineName: 'a_1_0' }] }] })
    expect(result.rootView.plain).to.equal(undefined)
  })
})

describe('Dates and times (sc-34894)', () => {
  const defaultsOf = async element => (await extractDefaults({ type: 'AdaptiveCard', body: [{ id: 'a', ...element }] })).rootView

  it('$TODAY is the date and time the card opens', async () => {
    for (const type of ['Input.Date', 'Input.DateTime']) {
      const before = new Date()
      const { a } = await defaultsOf({ type, value: '$TODAY' })
      expect(a).to.be.a('date')
      expect(a - before).to.be.within(0, 5000)
    }
  })

  it('boxes for day, month and year keep nothing beside the date', async () => {
    const values = await defaultsOf({ type: 'Input.Date', style: 'boxes', value: '2026-01-31' })
    expect(Object.keys(values).filter(k => !k.startsWith('$'))).to.eql(['a'])
    expect(values.a).to.equal('2026-01-31')
  })

  it('a date range starts with both of its answers empty', async () => {
    const values = await defaultsOf({ type: 'Input.DateRange', startId: 'from', endId: 'to' })
    expect(Object.entries(values).filter(([k]) => !k.startsWith('$'))).to.eql([['from', null], ['to', null]])
  })
})
