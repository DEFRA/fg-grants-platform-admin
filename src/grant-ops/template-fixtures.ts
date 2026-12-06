import type { RequirementTemplateDefinition } from './repositories/requirements.repository.ts'
import { deliveryTemplate } from './test-fixtures.ts'

export const everyTypeTemplate = (): RequirementTemplateDefinition =>
  deliveryTemplate({
    components: [
      {
        component: 'paragraph',
        text: '{{name}} {{details}} {{amount}} {{startDate}} {{yearly}} {{cover}} {{animals}}'
      }
    ],
    parameters: {
      name: { type: 'text', label: 'Name', required: true },
      details: {
        type: 'textarea',
        label: 'Details',
        required: false,
        maxLength: 200
      },
      amount: { type: 'number', label: 'Amount', required: true, unit: '%' },
      startDate: { type: 'date', label: 'Start date', required: true },
      yearly: { type: 'dayMonth', label: 'Yearly date', required: true },
      cover: {
        type: 'select',
        label: 'Cover',
        required: true,
        options: [
          { value: 'STANDARD', label: 'Standard', text: 'standard cover' },
          {
            value: 'CUSTOM',
            label: 'Custom',
            text: 'at least {{minCover}}% cover',
            parameters: {
              minCover: {
                type: 'number',
                label: 'Minimum cover',
                required: true
              }
            }
          }
        ]
      },
      animals: {
        type: 'multiselect',
        label: 'Animals',
        required: true,
        options: [
          { value: 'CATTLE', label: 'Cattle', text: 'cattle' },
          { value: 'SHEEP', label: 'Sheep', text: 'sheep' }
        ]
      }
    }
  })
