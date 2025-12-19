const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const CopyWebpackPlugin = require('copy-webpack-plugin');

module.exports = (env, argv) => {
  const isProduction = argv.mode === 'production';

  return {
    mode: argv.mode || 'production',
    entry: {
      widget: './src/widget/widget.tsx',
      configuration: './src/configuration/configuration.ts',
      preview: './src/preview/preview.tsx'
    },
    output: {
      filename: '[name].bundle.js',
      path: path.resolve(__dirname, 'dist'),
      clean: true,
      publicPath: ''
    },
    resolve: {
      extensions: ['.ts', '.tsx', '.js']
    },
    module: {
      rules: [
        {
          test: /\.tsx?$/,
          use: 'ts-loader',
          exclude: /node_modules/
        },
        {
          test: /\.scss$/,
          use: ['style-loader', 'css-loader', 'sass-loader']
        },
        {
          test: /\.css$/,
          use: ['style-loader', 'css-loader']
        }
      ]
    },
    plugins: [
      new HtmlWebpackPlugin({
        template: './src/widget/widget.html',
        filename: 'widget.html',
        chunks: ['widget']
      }),
      new HtmlWebpackPlugin({
        template: './src/configuration/configuration.html',
        filename: 'configuration.html',
        chunks: ['configuration']
      }),
      new HtmlWebpackPlugin({
        template: './src/preview/preview.html',
        filename: 'preview.html',
        chunks: ['preview']
      }),
      new CopyWebpackPlugin({
        patterns: [
          { from: 'public/sdk', to: 'sdk' },
          { from: 'public/img', to: 'img', noErrorOnMissing: true }
        ]
      })
    ],
    optimization: {
      minimize: isProduction
    },
    devtool: isProduction ? 'source-map' : 'eval-source-map',
    devServer: {
      static: {
        directory: path.join(__dirname, 'dist'),
      },
      port: 3000,
      server: 'https',
      hot: true,
      headers: {
        'Access-Control-Allow-Origin': '*',
      },
      client: {
        overlay: {
          warnings: false,
          errors: true,
        },
      },
    }
  };
};
