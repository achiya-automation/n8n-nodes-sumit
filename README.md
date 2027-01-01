# n8n-nodes-sumit

This is an n8n community node for [Sumit](https://sumit.co.il), the Israeli accounting, billing and CRM platform. Use it to create invoices, receipts and quotations, charge customers, and work with the customers and the CRM records in Sumit from your n8n workflows.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Examples](#examples) · [Node versions](#node-versions) · [Compatibility](#compatibility) · [Troubleshooting](#troubleshooting) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation, and enter `n8n-nodes-sumit` as the package name.

## Credentials

You need a Sumit organization and its private API key.

1. Log in to Sumit and open the [API keys page](https://app.sumit.co.il/developers/keys/).
2. Copy the company ID and the private API key.
3. In n8n, create a credential of the type **Sumit API** and fill in:

| Field | Value |
| --- | --- |
| Company ID | The number of your organization |
| API Key | The private API key |
| Base URL | `https://api.sumit.co.il`. Keep the default. |

n8n tests the credential when you save it. An API key can be limited to some areas of Sumit. Operations outside these areas are refused by Sumit, and the node shows its message.

## Operations

| Resource | Operations |
| --- | --- |
| Company | Create, Get, Get Many Quotas, Update |
| CRM Data | Archive Entity, Create Entity, Delete Entity, Get Entity, Get Many Entities, Update Entity |
| CRM Schema | Get Folder, Get Many Folders |
| CRM View | Get Many |
| Customer | Create, Create Remark, Get, Get Details URL, Get Many, Update |
| Document | Add Expense, Cancel, Create, Download PDF, Get, Get Debt, Get Debt Report, Get Many, Move to Books, Send |
| General | Get Exchange Rate, Get Next Document Number, Get VAT Rate, Set Next Document Number, Update Settings, Verify Bank Account |
| Income Item | Create, Get Many |
| Payment | Charge Customer, Create Payment Page, Get, Get Many |
| Payment Method | Get for Customer, Remove, Set for Customer |
| Stock | Get Many |
| User | Create |
| User Permission | Remove, Set |

Good to know:

- **Get Many** operations return one item per record, and offer **Return All** and **Limit**.
- **Simplify** returns up to 10 useful fields of a record. Turn it off to get everything that Sumit sends.
- **Document: Create** issues a real document, unless you add the field **Is Draft**. A final document cannot be deleted, only cancelled with a credit document.
- **Document: Create** reads the prices in the currency of the document, which is the currency of your company unless you add **Currency**.
- **Document: Create** records payments that you already received. It does not charge anyone. To collect money, use **Payment: Charge Customer** or **Payment: Create Payment Page**.
- **Payment: Charge Customer** stops with a message when the payment is declined.
- **Company: Create** is a paid service of Sumit, and runs only when **Approve Payment** is on.

## Trigger

**Sumit Trigger** starts a workflow when a record in a Sumit folder is created, updated, archived or deleted. Everything in Sumit lives in folders, including documents, payments and customers, so the same trigger covers all of them.

1. Turn on the Triggers application in Sumit.
2. Add **Sumit Trigger** to a workflow, select an **Event**, and select a **Folder** from the list.
3. Optional: add **View ID** to react only to records that appear in a view of the folder.
4. Activate the workflow. The node adds the webhook in Sumit, and removes it when you deactivate the workflow.

Sumit needs to reach your n8n instance from the internet.

## Examples

### Issue an invoice and keep the PDF

1. **Sumit**, resource **Document**, operation **Create**
   - Document Type: `Invoice`
   - Customer: Name `Nathan Smith`, Email `nathan@example.com`
   - Items: Item Name `Monthly Support`, Quantity `1`, Unit Price `500`
2. **Sumit**, resource **Document**, operation **Download PDF**
   - Document, By ID: `{{ $json.DocumentID }}`
3. **Google Drive**, operation **Upload**, with the input binary field `data`

While you build the workflow, add **Is Draft** in the first node and turn it on.

### Report open balances once a week

1. **Schedule Trigger**, every week
2. **Sumit**, resource **Document**, operation **Get Debt Report**, with **Return All** on
3. **Filter**, `{{ $json.Debt }}` is larger than `0`
4. **Sumit**, resource **Customer**, operation **Get**, Customer by ID `{{ $json.CustomerID }}`
5. **Slack** or **Send Email**, with the name of the customer and the balance

### Import this workflow

Copy this into the n8n editor, and select your credential in the node. It reads the 10 latest customers and changes nothing in Sumit.

```json
{
  "nodes": [
    {
      "parameters": {},
      "id": "6f0c2f0e-7a53-4e0c-9a35-0a4f0e6f3b01",
      "name": "When clicking 'Execute workflow'",
      "type": "n8n-nodes-base.manualTrigger",
      "typeVersion": 1,
      "position": [0, 0]
    },
    {
      "parameters": {
        "resource": "customer",
        "operation": "getAll",
        "limit": 10
      },
      "id": "6f0c2f0e-7a53-4e0c-9a35-0a4f0e6f3b02",
      "name": "Get many customers",
      "type": "n8n-nodes-sumit.sumit",
      "typeVersion": 2,
      "position": [220, 0]
    }
  ],
  "connections": {
    "When clicking 'Execute workflow'": {
      "main": [[{ "node": "Get many customers", "type": "main", "index": 0 }]]
    }
  }
}
```

## Node versions

Package version 3 adds version 2 of both nodes. New nodes use it automatically.

Nodes that are already in your workflows stay on version 1, with the same operations and parameters. The few exceptions are in the changelog. In version 1 the **Sumit** node returns the answer of Sumit as it is:

```json
{ "Status": 0, "UserErrorMessage": null, "TechnicalErrorDetails": null, "Data": {} }
```

A `Status` other than `0` means that Sumit refused the request, and in version 1 the workflow continues. Version 2 returns only the content of `Data`, and stops with the message of Sumit when a request is refused. To move a workflow to version 2, add the node again, and replace expressions such as `$json.Data.DocumentID` with `$json.DocumentID`.

See the [changelog](https://github.com/achiya-automation/n8n-nodes-sumit/blob/main/CHANGELOG.md) for all the changes.

## Compatibility

Tested with n8n 2.50. The package has no runtime dependencies.

## Troubleshooting

- **Sumit rejected these credentials**: check that the company ID and the API key belong to the same organization, and that you copied the private key.
- **The trigger does not activate**: check that the Triggers application is turned on in Sumit, and that the API key has full access.
- **A customer was created twice**: in **Customer**, use the search mode **By External Identifier** or **By Company Number** instead of **Automatic**.

## Resources

- [Sumit API reference](https://app.sumit.co.il/help/developers/swagger/index.html)
- [Sumit help center](https://help.sumit.co.il/)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
- [Issues and questions](https://github.com/achiya-automation/n8n-nodes-sumit/issues)

## Development

```bash
npm ci
npm run lint
npm test
npm run dev
```

The tests run the compiled nodes against a local stand-in for the Sumit API. They need no account.

## License

[MIT](LICENSE.md)

This node is built and maintained by [Achiya Automation](https://achiya-automation.com/en/). It is not an official product of Sumit.
