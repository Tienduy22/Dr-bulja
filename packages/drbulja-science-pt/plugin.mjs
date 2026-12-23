import { definePlugin } from 'emdash';

export function createPlugin() {
  return definePlugin({
    id: 'drbulja-science-pt',
    version: '1.3.0',
    admin: {
      entry: '@drbulja/science-pt/admin',
      portableTextBlocks: [
        {
          type: 'drbulja_equation',
          label: 'LaTeX equation',
          icon: 'code',
          description: 'LaTeX only — normal text stays in the rich-text editor',
          fields: [
            { type: 'text_input', action_id: 'latex', label: 'LaTeX source', multiline: true, placeholder: String.raw`f_0=\frac{1}{2\pi\sqrt{LC}}` },
            { type: 'select', action_id: 'display', label: 'Display', options: [
              { label: 'Block', value: 'display' },
              { label: 'Inline', value: 'inline' },
            ] },
          ],
        },
        {
          type: 'drbulja_figure',
          label: 'Scientific figure',
          icon: 'video',
          description: 'Select an EmDash Media image for new figures; existing figure keys remain supported.',
          fields: [
            { type: 'media_picker', action_id: 'image', label: 'Image from Media Library' },
            { type: 'text_input', action_id: 'figureKey', label: 'Legacy figure key (existing articles)' },
            { type: 'text_input', action_id: 'caption', label: 'Caption' },
            { type: 'text_input', action_id: 'alt', label: 'Alt text' },
          ],
        },
        {
          type: 'drbulja_table',
          label: 'Scientific table',
          icon: 'code',
          description: 'Edit existing and new tables by row and cell. Header flags and colspan are preserved.',
          fields: [
            {
              type: 'repeater', action_id: 'tableRows', label: 'Table rows', item_label: 'Row',
              fields: [
                { type: 'number_input', action_id: 'columnCount', label: 'Cells in this row (1–5)', min: 1, max: 5 },
                { type: 'text_input', action_id: 'cell1', label: 'Column 1' },
                { type: 'number_input', action_id: 'span1', label: 'Column 1 span', min: 1, max: 5 },
                { type: 'toggle', action_id: 'header1', label: 'Column 1 heading' },
                { type: 'text_input', action_id: 'cell2', label: 'Column 2' },
                { type: 'number_input', action_id: 'span2', label: 'Column 2 span', min: 1, max: 5 },
                { type: 'toggle', action_id: 'header2', label: 'Column 2 heading' },
                { type: 'text_input', action_id: 'cell3', label: 'Column 3' },
                { type: 'number_input', action_id: 'span3', label: 'Column 3 span', min: 1, max: 5 },
                { type: 'toggle', action_id: 'header3', label: 'Column 3 heading' },
                { type: 'text_input', action_id: 'cell4', label: 'Column 4' },
                { type: 'number_input', action_id: 'span4', label: 'Column 4 span', min: 1, max: 5 },
                { type: 'toggle', action_id: 'header4', label: 'Column 4 heading' },
                { type: 'text_input', action_id: 'cell5', label: 'Column 5' },
                { type: 'number_input', action_id: 'span5', label: 'Column 5 span', min: 1, max: 5 },
                { type: 'toggle', action_id: 'header5', label: 'Column 5 heading' },
              ],
            },
          ],
        },
      ],
    },
  });
}
export default createPlugin;
