# Work Item Tree Visualization

An interactive Azure DevOps dashboard widget that visualizes work item hierarchies in a dynamic, navigable tree structure.

[![Visual Studio Marketplace](https://img.shields.io/badge/Visual%20Studio-Marketplace-blue?logo=visualstudio)](https://marketplace.visualstudio.com/items?itemName=HenkenTech.work-item-tree-visualization)
[![Version](https://img.shields.io/badge/version-2.0.14-green)](https://marketplace.visualstudio.com/items?itemName=HenkenTech.work-item-tree-visualization)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](http://makeapullrequest.com)

<img src="public/img/logo.png" alt="Work Item Tree Visualization Logo" width="128">

## 📸 Visual Previews

### Vertical Layout (Top-to-Bottom)
![Vertical Layout Preview](docs/screenshots/egVertical.png)

### Horizontal Layout (Left-to-Right)
![Horizontal Layout Preview](docs/screenshots/egHorizontal.png)

## ⚠️ Disclaimer

**This widget was 100% vibe coded using various IDEs and AI assistance.** I'm a beginner developer learning as I go, and this project is a personal learning experience.

**No Support Provided**: This extension is provided as-is with no guarantees or support. Use at your own risk. If you encounter issues, you're welcome to fork the repo and fix them yourself!

**That said**: Pull requests, feedback, and contributions are very much welcome! If you find bugs or want to add features, please contribute back to the community. See the [Contributing](#contributing) section below.

## ✨ Features

### 🌳 Interactive Tree Visualization
- **Hierarchical Layout**: View work items in a clear parent-child tree structure.
- **Click to Recenter**: Click any node to make it the center of the tree and explore its children.
- **Zoom and Pan**: Use mouse wheel to zoom and click-drag to pan around large trees.
- **Direct Navigation**: Click work item titles to open them in Azure DevOps.

### ⚙️ Flexible Configuration
- **Root Work Item**: Start your tree from any work item (Epic, Feature, User Story, etc.).
- **Depth Control**: Configure tree depth from 1 to 5 levels.
- **Work Item Type Filtering**: Choose which work item types to display (e.g., only Epics, Features, and User Stories).
- **Orientation**: Switch between vertical (top-to-bottom) and horizontal (left-to-right) layouts.

### 🎨 Visual Customization
- **Dynamic Colors**: Automatically uses your Azure DevOps work item type and state colors.
- **Highlight Non-Closed Items**: Optionally highlight work items that aren't closed/completed with dashed borders.
- **Configurable Display Fields**: Choose up to 3 fields to display on each node (e.g., State, Assigned To).
- **Hover Tooltips**: Select up to 5 additional fields to show on hover callouts.
- **Custom Canvas Background**: Set your preferred background color to match your dashboard.

## 🚀 Installation & Setup

> [!IMPORTANT]
> **Marketplace Publication Status**: Currently, this extension is not available for direct installation from the Public Azure DevOps Marketplace. To use it, you must either upload the VSIX file manually or build it from source.

### Option 1: Using a Release VSIX (Easiest)

1. **Download the VSIX**: Go to the [Releases](../../releases) page and download the latest `.vsix` file.
2. **Request Access**: Alternatively, I can share the extension directly with your organization. Email me at [max@henken.tech](mailto:max@henken.tech) with your Azure DevOps Organization name.

### Option 2: Build & Publish Yourself (Recommended for custom versions)

If you want to maintain your own version or contribute changes, follow these steps:

1. **Create a Publisher Account**:
   - Go to the [Visual Studio Marketplace Management Portal](https://marketplace.visualstudio.com/manage).
   - Create a new publisher if you don't have one. Note your **Publisher ID**.

2. **Update the Manifest**:
   - Open [vss-extension.json](vss-extension.json).
   - Change the `"publisher"` field to your Publisher ID.
   - (Optional) Change the `"id"` to something unique.

3. **Build the Package**:
   ```bash
   npm install
   npm run package
   ```
   This will generate a `.vsix` file in the project root.

4. **Upload to Azure DevOps**:
   - Go to your organization settings: `https://dev.azure.com/{your-org}/_settings/extensions`.
   - Click **"Browse local extensions"** then **"Manage extensions"**.
   - Click **"Upload extension"** and select your `.vsix` file.
   - Once uploaded, click on the extension and select **"Install"**.

### 🧩 Add Widget to Dashboard

1. Navigate to your Azure DevOps **Dashboard**.
2. Click **Edit** in the top right.
3. Search for **"Work Item Tree"** in the widget catalog.
4. Add it to the dashboard and click the **Settings (⚙️)** gear icon on the widget to configure it.

## 🛠 Configuration Options

| Category | Option | Description | Emoji |
| :--- | :--- | :--- | :---: |
| **Identity** | **Root Work Item ID** | The ID of the work item that serves as the top of the tree. | 🆔 |
| **Depth** | **Max Depth** | How many levels of children to fetch and display (1-5). | 📏 |
| **Filters** | **Work Item Types** | Comma-separated list (or multi-select in UI) of types to show. Empty = All. | 🔍 |
| **Layout** | **Orientation** | Choose 'Vertical' (Top-Down) or 'Horizontal' (Left-Right). | ↔️ |
| **Display** | **Node Fields** | Up to 3 field reference names to display inside the node (e.g., `System.AssignedTo`). | 🖼️ |
| **Detail** | **Callout Fields** | Up to 5 field reference names to show in the hover tooltip. | 💬 |
| **Visual** | **Highlight Non-Closed** | Uses dashed borders for items not in a 'Closed' or 'Completed' state. | ✨ |
| **Theme** | **Canvas Background** | Hex code for the widget background (e.g., `#f4f4f4`). | 🎨 |

## 💻 Development

### Setup & Build
```bash
# Install dependencies
npm install

# Live Development (Webpack Dev Server)
npm run dev

# Build Production Assets
npm run build
```

### Architecture
- **React 19**: Modern UI rendering.
- **React Flow**: Handles the interactive canvas, zooming, and panning.
- **D3.js**: Used for the tree layout algorithms.
- **Azure DevOps SDK**: Secure communication with Azure DevOps APIs.

For deep technical details, check out [CLAUDE.md](CLAUDE.md).

## 🤝 Contributing

**Pull requests are welcome!** I'm learning as I go, so if you see a better way to do something, please share it.

1. Fork the Project.
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`).
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`).
4. Push to the Branch (`git push origin feature/AmazingFeature`).
5. Open a Pull Request.

## 📜 License

Distributed under the **MIT License**. See `LICENSE` for more information.

---
Built with ❤️ by Maximilian Henkensiefken | [max@henken.tech](mailto:max@henken.tech)
