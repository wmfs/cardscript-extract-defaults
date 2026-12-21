const { marked } = require('marked')
const { gfmHeadingId } = require('marked-gfm-heading-id')
const dottie = require('dottie')

// Cardscript plugins (sc-34960), registered with registerPlugin from @wmfs/cardscript-schema
const PLUGINS = Symbol.for('wmfs.cardscript.plugins')
const pluginElement = type => globalThis[PLUGINS] && globalThis[PLUGINS].elements.get(type)

module.exports = async function extractDefaults (cardscript) {
  marked.use(gfmHeadingId({}))

  const defaultValues = {
    rootView: {},
    cardLists: {}
  }

  defaultValues.rootView.$CARD_DATA_HAS_CHANGED = false

  try {
    const position = await getCurrentPosition()
    const lng = position.coords.longitude
    const lat = position.coords.latitude
    defaultValues.rootView.$GEOLOCATION = { lat, lng }
  } catch (err) {
    defaultValues.rootView.$GEOLOCATION = null
    console.log('Geolocation is not supported by this browser')
  }

  const cardListPath = []

  function parseElement (element) {
    const plugin = pluginElement(element.type)
    if (plugin) {
      // A plugin element sets its own defaults, which can cover several data keys
      const values = plugin.defaults ? plugin.defaults(element) || {} : {}
      for (const [id, value] of Object.entries(values)) applyDefaultValue(defaultValues, value, cardListPath, id)
      return
    }

    const defaultValue = extractDefaultValue(element)

    switch (element.type) {
      case 'Container':
      case 'Column':
      case 'Tab':
      case 'Step':
        element.items.forEach(parseElement)
        break
      case 'ColumnSet':
        element.columns.forEach(parseElement)
        break
      case 'FactSet':
        if (Array.isArray(element.facts)) {
          element.facts.forEach(parseElement)
        }
        break
      case 'Collapsible':
        element.card.body.forEach(parseElement)
        break
      case 'ActionSet':
        if (Array.isArray(element.actions)) element.actions.forEach(parseElement)
        break
      case 'Action.ApiLookup':
        // A lookup (sc-35263) keeps its search state in data.<id>
        if (element.id && element.ctxPaths) {
          const state = {
            results: [],
            summary: { totalHits: 0 },
            pagination: { page: 1, offset: 0, limit: element.resultsPerPage || null, totalPages: 0 },
            loading: false,
            searched: false
          }

          applyDefaultValue(defaultValues, state, cardListPath, element.id)
        }
        break
      case 'CardList':
        applyDefaultValue(defaultValues, [], cardListPath, element.id)

        if (element.instanceTemplate && element.instanceTemplate.selectionType === 'single') {
          applyDefaultValue(defaultValues, null, cardListPath, `${element.id}Selected`)
        }

        cardListPath.push(element.id)

        defaultValues.cardLists[element.id] = {}
        element.card.body.forEach(parseElement)

        cardListPath.pop()

        break
      case 'Input.DateTime':
        if (defaultValue !== undefined) {
          applyDefaultValue(defaultValues, defaultValue === '$TODAY' ? new Date() : defaultValue, cardListPath, element.id)
        }

        break
      case 'Input.Date':
        if (defaultValue !== undefined) {
          applyDefaultValue(defaultValues, defaultValue === '$TODAY' ? new Date() : defaultValue, cardListPath, element.id)
        }

        if (element.theme === 'GDS') {
          const defaultValue_ = {
            date: null,
            month: null,
            year: null
          }

          applyDefaultValue(defaultValues, defaultValue_, cardListPath, element.id + '_$DATE')
        }

        break
      case 'Input.Number':
      case 'Input.Slider':
      case 'Input.Text':
      case 'Input.Name':
      case 'Input.Email':
      case 'Input.TelephoneNumber':
      case 'Input.Time':
      case 'Input.Toggle':
        if (defaultValue !== undefined) {
          applyDefaultValue(defaultValues, defaultValue, cardListPath, element.id)
        }
        break
      case 'Input.ChoiceSet':
        if (typeof element.choicesPath === 'string' && element.choicesPath.length) {
          applyDefaultValue(defaultValues, [], cardListPath, `${element.id}SelectedChoices`)
        }
        if (defaultValue !== undefined) {
          applyDefaultValue(defaultValues, defaultValue, cardListPath, element.id)
        }
        break
      case 'Input.Signature':
        applyDefaultValue(defaultValues, false, cardListPath, `${element.id}OpenModal`)
        if (element.allowNameInput) {
          applyDefaultValue(defaultValues, defaultValue, cardListPath, `${element.id}Name`)
        }
        break
      case 'AdaptiveCard': {
        if (element.id && element.arrayPath) {
          if (element.selectionType === 'single' || element.selectionType === 'multi') {
            const defaultValue = element.selectionType === 'single' ? {} : []

            applyDefaultValue(defaultValues, defaultValue, cardListPath, element.id + 'Selected')
          }
        }
        break
      }
      case 'MarkupTable': {
        if (element.id) {
          if (element.selectionType === 'single' || element.selectionType === 'multi') {
            const defaultValue = element.selectionType === 'single' ? {} : []

            applyDefaultValue(defaultValues, defaultValue, cardListPath, element.id + 'Selected')
          }
        }
        break
      }
      case 'Table':
        if (element.selectionType) {
          applyDefaultValue(defaultValues, [], cardListPath, `${element.id}Selected`)
          // Apply on root as well
          applyDefaultValue(defaultValues, [], [], `${element.id}Selected`)
        }
        break
      case 'Stepper':
        applyDefaultValue(defaultValues, 0, cardListPath, `${element.id}Stepper`)

        element.steps.forEach(parseElement)
        break
      case 'TabSet':
        applyDefaultValue(defaultValues, 'tab-0', cardListPath, `${element.id}TabSet`)
        applyDefaultValue(defaultValues, element.tabs.map(t => t.showWhen), cardListPath, `${element.id}TabSetShowWhens`)

        element.tabs.forEach(parseElement)
        break
      case 'List':
        if (element.selectionType === 'single' || element.selectionType === 'multi') {
          const defaultValue = element.selectionType === 'single' ? {} : []

          applyDefaultValue(defaultValues, defaultValue, cardListPath, element.id)
        }
        break
      case 'Map':
      case 'Input.Map': {
        if (element.id) {
          applyDefaultValue(defaultValues, null, cardListPath, element.id + 'MapFlyTo')
        }

        const markers = element.markers ? [...element.markers] : []
        if (element.centre && element.centre.show) markers.push(element.centre)

        for (const [idx, m] of markers.entries()) {
          if (element.type === 'Input.Map') {
            const applyDefaultMapMarkerValue = (id, val) => {
              if (id !== undefined) {
                applyDefaultValue(defaultValues, val || 0, cardListPath, id)
              }
            }

            applyDefaultMapMarkerValue(m.latitude)
            applyDefaultMapMarkerValue(m.longitude)
            applyDefaultMapMarkerValue(m.x, 433938.00)
            applyDefaultMapMarkerValue(m.y, 288128.00)
          }

          const id_ = `${element.id}_MAP_PROMPT_${idx}`
          const defaultValue_ = {
            show: false,
            lat: m.defaultLatitude || null,
            lng: m.defaultLongitude || null,
            x: m.defaultX || null,
            y: m.defaultY || null
          }

          applyDefaultValue(defaultValues, defaultValue_, cardListPath, id_)
        }

        break
      }
      case 'TextBlock':
        if (element.id && element.markdown) {
          const compiledMarkdown = marked(element.text, { sanitize: true })
          applyDefaultValue(defaultValues, compiledMarkdown, cardListPath, `${element.id}CompiledMarkdown`)
        }
        break
      case 'Tree':
        applyDefaultValue(defaultValues, element.nodes, cardListPath, element.id)

        if (element.selectionType) {
          const defaultValue = element.selectionType === 'single' ? {} : []
          applyDefaultValue(defaultValues, defaultValue, cardListPath, `${element.id}Selected`)
        }
        break
      case 'Input.Chat':
        if (element.id) {
          applyDefaultValue(defaultValues, null, cardListPath, `${element.id}ChatInput`)
          applyDefaultValue(defaultValues, [], cardListPath, `${element.id}ChatMessages`)
          applyDefaultValue(defaultValues, {}, cardListPath, 'chatControls')
        }
        break
    }
  }

  cardscript.body.forEach(parseElement)
  if (Array.isArray(cardscript.actions)) cardscript.actions.forEach(parseElement)
  return defaultValues
}

function extractDefaultValue ({ type, value, isMultiSelect, editor }) {
  let defaultValue = value

  if (isMultiSelect) {
    let values = []

    if (Array.isArray(value)) {
      values = value
    } else if (typeof value === 'string') {
      values = value.split(',')
    }

    defaultValue = values
  }

  if ((defaultValue === undefined || defaultValue === null) && type === 'Input.Text' && editor) {
    // Some text editors don't like being passed null...
    defaultValue = ''
  }

  if (type === 'Input.Toggle') {
    if (value !== undefined) {
      if (value === 'true') defaultValue = true
      if (value === 'false') defaultValue = false
    } else {
      defaultValue = false
    }
  }

  if (defaultValue === undefined) {
    defaultValue = null
  }
  return defaultValue
}

function applyDefaultValue (defaultValues, defaultValue, cardListPath, id) {
  const cardListId = cardListPath.length > 0 ? cardListPath[cardListPath.length - 1] : null

  if (cardListId) {
    dottie.set(defaultValues, ['cardLists', cardListId, id].join('.'), defaultValue)
  } else {
    dottie.set(defaultValues, ['rootView', id].join('.'), defaultValue)
  }
}

function getCurrentPosition (options = {}) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options)
  })
}
