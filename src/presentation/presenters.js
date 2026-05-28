import * as Main from "resource:///org/gnome/shell/ui/main.js";

import * as Log from "../util/log.js";

const MORE_ITEMS_ID = "#00#";
const MORE_ITEMS_LABEL_TEXT = "...";
const pendingContainerStops = new Set();

const _buildPendingActionKey = (section, id) => `${section}:${id}`;

const _isPendingContainerStop = (section, id) =>
    pendingContainerStops.has(_buildPendingActionKey(section, id));

export class MenuPresenter {
    /**
     * @param {MenuView} view
     * @param {Factory} params.factory
     */
    constructor(view, params) {
        this.LOGTAG = "MenuPresenter";
        this.view = view;
        this.factory = params.factory;
        this.events = {};
        this.views = {};
        this.sections = this.factory.buildActiveSections();

        this.view.showIcon(this.sections);
    }

    setupEvents() {
        this.events["onClick"] = this.view.addClickEvent();
        Log.d(this.LOGTAG, `Added "onClick" event: ${this.events["onClick"]}`);
    }

    setupView() {
        Log.d(this.LOGTAG, "Rendering menu...");
        this.view.clear();

        this.view.showSectionContainer();
        this.sections.forEach((section, index) => {
            const sectionView = this.view.buildSectionView(section);
            Log.i(this.LOGTAG, `Add section: "${sectionView.asString}"`);

            this.views[section] = sectionView;
            this.view.showSection(sectionView, index);
        });
    }

    onClick() {
        Log.d(this.LOGTAG, "On click menu");
        if (this.view.isOpen()) {
            Log.d(this.LOGTAG, "Refreshing menu...");
            this.sections = this.factory.buildActiveSections();
            this.setupView();
        }
    }

    onDestroy() {
        Log.i(this.LOGTAG, `Events: "${this.events}"`);
        Log.i(this.LOGTAG, `Views: "${this.views}"`);
        this._removeEvents();
        this._removeViews();
    }

    _removeEvents() {
        Object.keys(this.events).forEach((event) => {
            const id = this.events[event];
            Log.d(this.LOGTAG, `Remove "${event}" event: ${id}`);
            this.view.removeEvent(id);
        });
        this.events = {};
    }

    _removeViews() {
        Object.keys(this.views).forEach((section) => {
            const sectionView = this.views[section];
            Log.i(this.LOGTAG, `Remove section: "${sectionView.asString}"`);
            this.view.hideSection(sectionView);
        });
        this.views = {};
    }
}

export class SectionPresenter {
    /**
     * @param {SectionView} view
     * @param {Factory} params.factory
     * @param {Pager} params.pager
     * @param {string} params.section
     * @param {string} params.icon
     */
    constructor(view, params) {
        this.LOGTAG = "SectionPresenter";
        this.view = view;
        this.factory = params.factory;
        this.pager = params.pager;
        this.section = params.section;
        this.icon = params.icon;
        this.items = [];
        this.page = this.pager.getFirstPage();
    }

    setupView() {
        this.view.showHeader(this.section, this.icon);
        this._addItems();
    }

    _addItems() {
        const getItems = this.factory.buildGetItemsAction(this.section);
        getItems()
            .then((items) => {
                const firstItemInPage = this.pager.getFirstItemInPage(
                    this.page,
                );
                const lastItemInPage = this.pager.getLastItemInPage(this.page);
                Log.d(
                    this.LOGTAG,
                    `Showing section ${this.section} page ${this.page} (${firstItemInPage}-${lastItemInPage})`,
                );

                if (!this.pager.isFirstPage(this.page)) {
                    this._addItemWithRefreshPageAction(this.page - 1);
                }

                items
                    .slice(firstItemInPage, lastItemInPage + 1)
                    .forEach((item) => this._addItem(item));

                if (!this.pager.isLastPage(this.page, items)) {
                    this._addItemWithRefreshPageAction(this.page + 1);
                }
            })
            .catch((error) => {
                Log.e(this.LOGTAG, `Error retrieving items: ${error.message}`);
                this._addErrorItem(error.message);
            });
    }

    _addItem(item) {
        const label = this.factory.buildItemLabel(this.section, item);
        const isPendingStop = _isPendingContainerStop(this.section, item.id);
        const itemView = this.view.buildRunnableSectionItemView(
            this.section,
            item.id,
            label,
            item.isEnabled,
            item.isRunning,
            item.canBeEnabled,
            item.isUser,
            isPendingStop,
        );
        this.showItem(itemView);
    }

    _addErrorItem(error) {
        const itemView = this.view.buildSectionItemView(this.section, 0, error);
        this.showItem(itemView);
    }

    _addItemWithRefreshPageAction(nextPage) {
        const changePageAction = () => {
            this.page = nextPage;
            this.onDestroy();
            this._addItems();
        };
        const itemView = this.view.buildClickableSectionItemView(
            this.section,
            MORE_ITEMS_ID,
            MORE_ITEMS_LABEL_TEXT,
            changePageAction,
        );
        this.showItem(itemView);
    }

    showItem(itemView) {
        Log.i(this.LOGTAG, `Add item: "${itemView.asString}"`);
        this.items.push(itemView);
        this.view.showItem(itemView);
    }

    onDestroy() {
        this.items.forEach((itemView) => {
            Log.i(this.LOGTAG, `Remove item: "${itemView.asString}"`);
            this.view.hideItem(itemView);
        });
        this.items = [];
    }
}

export class SectionItemPresenter {
    /**
     * @param {SectionItemView} view
     * @param {Factory} params.factory
     * @param {string} params.section
     * @param {string} params.id
     * @param {string} params.labelText
     */
    constructor(view, params) {
        this.LOGTAG = "SectionItemPresenter";
        this.view = view;
        this.factory = params.factory;
        this.section = params.section;
        this.id = params.id;
        this.labelText = params.labelText;
        this.events = {};

        this.view.showLabel(params.labelText);
    }

    setupEvents() {
        this.events["onMouseOver"] = this.view.addMouseOverEvent();
    }

    onMouseOver() {
        Log.d(this.LOGTAG, `On mouse over: "${this.labelText}"`);
        this.view.showFullLabel();
    }

    onDestroy() {
        Object.keys(this.events).forEach((type) => {
            const id = this.events[type];
            Log.d(this.LOGTAG, `Remove "${type}" event: ${id}`);
            this.view.removeEvent(id);
        });
        this.events = {};
    }
}

export class ClickableSectionItemPresenter extends SectionItemPresenter {
    /**
     * @param {SectionItemView} view
     * @param {Factory} params.factory
     * @param {string} params.section
     * @param {string} params.id
     * @param {string} params.labelText
     * @param {Function} params.action
     */
    constructor(view, params) {
        super(view, params);
        this.LOGTAG = "ClickableSectionItemPresenter";
        this.action = () => {};
    }

    setupClickableEvents(action) {
        super.setupEvents();

        this.action = action;
        this.events["onClick"] = this.view.addMouseClickEvent();
    }

    onMouseClick() {
        Log.d(this.LOGTAG, `On click: "${this.labelText}"`);
        this.action(this.id);
    }
}

export class RunnableSectionItemPresenter extends SectionItemPresenter {
    /**
     * @param {SectionItemView} view
     * @param {Factory} params.factory
     * @param {string} params.section
     * @param {string} params.id
     * @param {string} params.labelText
     * @param {boolean} params.isEnabled
     * @param {boolean} params.isRunning
     * @param {boolean} params.canBeEnabled
     * @param {boolean} params.isUser
     */
    constructor(view, params) {
        super(view, params);
        this.LOGTAG = "RunnableSectionItemPresenter";
        this.actions = {};
    }

    setupRunnableEvents(isEnabled, isRunning, canBeEnabled, isUser = false) {
        super.setupEvents();

        if (this._isPendingContainerStop()) {
            return;
        }

        let actionTypes = this.factory.buildItemActionTypes(
            this.section,
            isEnabled,
            isRunning,
            canBeEnabled,
        );
        actionTypes.forEach((type) => {
            const action = this.factory.buildItemAction(
                this.section,
                type,
                isUser,
            );
            if (action !== null) {
                this.actions[type] = action;
                this.events[type] = this.view.showButton(type);
            }
        });
    }

    onButtonClicked(type) {
        Log.d(this.LOGTAG, `On "${type}" button clicked: "${this.labelText}"`);
        if (type === this.factory.ActionType.DETAILS) {
            this._toggleDetails();
            return;
        }

        const isContainerStop = this._isContainerStopAction(type);
        if (isContainerStop) {
            if (this._isPendingContainerStop()) {
                return;
            }
            this._beginContainerStop();
        }

        let actionResult;
        try {
            actionResult = this.actions[type](this.id);
        } catch (error) {
            actionResult = Promise.reject(error);
        }

        this.view.closeMenu();
        this.view.hideButtons();
        Promise.resolve(actionResult)
            .then(() => {
                Main.notify("SerMon Plus", this._buildSuccessMessage(type));
            })
            .catch((error) => {
                Log.e(
                    this.LOGTAG,
                    `Cannot execute "${type}" action on "${this.labelText}": ${error.message}`,
                );
                Main.notify("SerMon Plus", this._buildErrorMessage(type, error));
            })
            .then(() => {
                if (isContainerStop) {
                    this._endContainerStop();
                }
            });
    }

    onDestroy() {
        super.onDestroy();
        this.actions = {};
    }

    _buildSuccessMessage(type) {
        const subject = this._buildSubjectLabel();
        switch (type) {
            case "start":
                return `${subject} iniciado: ${this.labelText}`;
            case "stop":
                return `${subject} detenido: ${this.labelText}`;
            case "restart":
                return `${subject} reiniciado: ${this.labelText}`;
            case "terminal":
                return `Terminal abierta: ${this.labelText}`;
            case "logs":
                return `Logs abiertos: ${this.labelText}`;
            default:
                return `Acción ejecutada: ${this.labelText}`;
        }
    }

    _buildErrorMessage(type, error) {
        const subject = this._buildSubjectLabel().toLowerCase();
        const detail = error.message ? ` (${error.message.trim()})` : "";
        switch (type) {
            case "start":
                return `No se pudo iniciar el ${subject}: ${this.labelText}${detail}`;
            case "stop":
                return `No se pudo detener el ${subject}: ${this.labelText}${detail}`;
            case "restart":
                return `No se pudo reiniciar el ${subject}: ${this.labelText}${detail}`;
            case "terminal":
                return `No se pudo abrir la terminal: ${this.labelText}${detail}`;
            case "logs":
                return `No se pudieron abrir los logs: ${this.labelText}${detail}`;
            default:
                return `No se pudo ejecutar la acción: ${this.labelText}${detail}`;
        }
    }

    _buildSubjectLabel() {
        switch (this.section) {
            case "Docker":
            case "Podman":
                return "Contenedor";
            default:
                return "Servicio";
        }
    }

    _beginContainerStop() {
        pendingContainerStops.add(_buildPendingActionKey(this.section, this.id));
        Main.notify(
            "SerMon Plus",
            `Deteniendo el contenedor ${this.labelText}`,
        );
    }

    _endContainerStop() {
        pendingContainerStops.delete(
            _buildPendingActionKey(this.section, this.id),
        );
    }

    _isPendingContainerStop() {
        return _isPendingContainerStop(this.section, this.id);
    }

    _isContainerStopAction(type) {
        return (
            type === this.factory.ActionType.STOP &&
            (this.section === this.factory.SectionType.DOCKER ||
                this.section === this.factory.SectionType.PODMAN)
        );
    }

    _toggleDetails() {
        if (this.view.isDetailsVisible()) {
            this.view.hideDetails();
            return;
        }

        this.view.showDetailsLoading();
        this.actions[this.factory.ActionType.DETAILS](this.id)
            .then((details) => {
                this.view.showDetails(details);
            })
            .catch((error) => {
                Log.e(
                    this.LOGTAG,
                    `Cannot retrieve details for "${this.labelText}": ${error.message}`,
                );
                this.view.showDetails(["No se pudieron cargar los detalles"]);
            });
    }
}
