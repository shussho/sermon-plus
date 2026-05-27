import GLib from "gi://GLib";

import * as CommandLine from "./commandLine.js";
import * as Log from "../util/log.js";
import Settings from "./settings.js";

const LOGTAG = "SystemdRepository";

const PROGRAM = "systemctl";
const COMMAND_LIST_ALL = "systemctl list-unit-files --type=service --all";
const COMMAND_LIST_LOADED = "systemctl list-units --type=service --all";
const COMMAND_TEMPLATE_ID_PARAM = "%id%";
const COMMAND_TEMPLATE_IS_ACTIVE = "systemctl is-active %id%";
const COMMAND_TEMPLATE_ENABLE = `pkexec systemctl enable ${COMMAND_TEMPLATE_ID_PARAM}`;
const COMMAND_TEMPLATE_START = `pkexec systemctl start ${COMMAND_TEMPLATE_ID_PARAM}`;
const COMMAND_TEMPLATE_RESTART = `pkexec systemctl restart ${COMMAND_TEMPLATE_ID_PARAM}`;
const COMMAND_TEMPLATE_STOP = `pkexec systemctl stop ${COMMAND_TEMPLATE_ID_PARAM}`;
const COMMAND_TEMPLATE_DISABLE = `pkexec systemctl disable ${COMMAND_TEMPLATE_ID_PARAM}`;
const COMMAND_TEMPLATE_DETAILS = `systemctl show ${COMMAND_TEMPLATE_ID_PARAM} --property=ActiveEnterTimestamp --property=ActiveEnterTimestampMonotonic`;
const FLAG_SYSTEM = "--system";
const FLAG_USER = "--user";
const ROWS_SEPARATOR = "\n";
const LIST_COLUMNS_SEPARATOR = " ";
const LIST_EMPTY_LINE = "";
const LIST_INDEX_ID = 0;
const LIST_INDEX_STATE = 1;
const LIST_INDEX_ACTIVE = 2;
const LIST_INDEX_RUNNING = 3;
const LIST_ID_NAME_SEPARATOR = ".";
const STATUS_ENABLED = "enabled"; // NOTE: could be either "enabled" or "enabled-runtime"
const STATUS_LOADED = "loaded";
const STATUS_GENERATED = "generated";
const STATUS_DISABLED = "disabled";
const STATUS_ACTIVE = "active";
const STATUS_RUNNING = "running";

/**
 * Check whether Systemd is installed.
 *
 * @return {boolean} true if Systemd is installed, false otherwise
 */
export const isInstalled = () => CommandLine.find(PROGRAM) !== null;

export const getCommandFlag = (isUser) => (isUser ? FLAG_USER : FLAG_SYSTEM);

/**
 * Retrieve all Systemd services.
 *
 * @return {Promise} the Systemd services as a list of { id, name, isEnabled, canBeEnabled, isActive, isRunning, isUser }, or fails if an error occur
 */
export const getServices = async (isUser = false) => {
    const flag = getCommandFlag(isUser);
    const stdout = await CommandLine.execute(`${COMMAND_LIST_LOADED} ${flag}`);

    const loadedServices = parseServices(stdout, isUser, false);
    let services = loadedServices;
    try {
        const unitFileServices = await getUnitFileServices(isUser);
        services = Settings.shouldShowOnlySystemdLoadedServices()
            ? mergeLoadedAndUnitFileServices(loadedServices, unitFileServices)
            : mergeAllAndLoadedServices(unitFileServices, loadedServices);
    } catch (error) {
        Log.w(
            LOGTAG,
            `Cannot retrieve systemd unit files: ${error.message}`,
        );
    }

    if (services.length === 0) {
        Log.w(LOGTAG, "No systemd service found!");
        throw new Error("No service found!");
    }

    return services;
};

const getUnitFileServices = async (isUser = false) => {
    const flag = getCommandFlag(isUser);
    const stdout = await CommandLine.execute(`${COMMAND_LIST_ALL} ${flag}`);
    return parseServices(stdout, isUser, true);
};

/**
 * Check whether a given Systemd service is running.
 *
 * @return {Promise} true if the given service is running, false otherwise
 */
export const isServiceRunning = async (id, isUser = false) => {
    let isActive = false;
    let command = COMMAND_TEMPLATE_IS_ACTIVE.replace(
        COMMAND_TEMPLATE_ID_PARAM,
        id,
    );
    if (isUser) {
        command += ` ${FLAG_USER}`;
    }

    try {
        const stdout = await CommandLine.execute(command);
        isActive = stdout.split(ROWS_SEPARATOR)[0].trim() === STATUS_ACTIVE;
    } catch (error) {
        Log.e(LOGTAG, `Cannot read systemd service "${id}": ${error.message}`);
    }

    return isActive;
};

/**
 * Enable a Systemd service.
 *
 * @param {string} id - the Systemd service ID
 * @param {boolean} isUser - whether it is a user service or not (i.e., a system service)
 * @return {Promise} resolves if Systemd service is enabled, or fails if an error occur
 */
export const enableService = (id, isUser = false) =>
    _runCommandFromTemplate(COMMAND_TEMPLATE_ENABLE, id, isUser);

/**
 * Start a Systemd service.
 *
 * @param {string} id - the Systemd service ID
 * @param {boolean} isUser - whether it is a user service or not (i.e., a system service)
 * @return {Promise} resolves if Systemd service is started, or fails if an error occur
 */
export const startService = (id, isUser = false) =>
    _runCommandFromTemplate(COMMAND_TEMPLATE_START, id, isUser);

/**
 * Restart a Systemd service.
 *
 * @param {string} id - the Systemd service ID
 * @param {boolean} isUser - whether it is a user service or not (i.e., a system service)
 * @return {Promise} resolves if Systemd service is restarted, or fails if an error occur
 */
export const restartService = (id, isUser = false) =>
    _runCommandFromTemplate(COMMAND_TEMPLATE_RESTART, id, isUser);

/**
 * Stop a Systemd service.
 *
 * @param {string} id - the Systemd service ID
 * @param {boolean} isUser - whether it is a user service or not (i.e., a system service)
 * @return {Promise} resolves if Systemd service is started, or fails if an error occur
 */
export const stopService = (id, isUser = false) =>
    _runCommandFromTemplate(COMMAND_TEMPLATE_STOP, id, isUser);

/**
 * Disable a Systemd service.
 *
 * @param {string} id - the Systemd service ID
 * @param {boolean} isUser - whether it is a user service or not (i.e., a system service)
 * @return {Promise} resolves if Systemd service is disabled, or fails if an error occur
 */
export const disableService = (id, isUser = false) =>
    _runCommandFromTemplate(COMMAND_TEMPLATE_DISABLE, id, isUser);

/**
 * Retrieve Systemd service start details.
 *
 * @param {string} id - the Systemd service ID
 * @param {boolean} isUser - whether it is a user service or not
 * @return {Promise} resolves to formatted detail lines
 */
export const getServiceDetails = async (id, isUser = false) => {
    let command = COMMAND_TEMPLATE_DETAILS.replace(
        COMMAND_TEMPLATE_ID_PARAM,
        id,
    );
    if (isUser) {
        command += ` ${FLAG_USER}`;
    }

    try {
        const stdout = await CommandLine.execute(command);
        return _parseServiceDetails(stdout);
    } catch (error) {
        Log.e(
            LOGTAG,
            `Cannot retrieve systemd service details "${id}": ${error.message}`,
        );
        throw error;
    }
};

const _runCommandFromTemplate = async (commandTemplate, id, isUser = false) => {
    let command = commandTemplate.replace(COMMAND_TEMPLATE_ID_PARAM, id);
    if (isUser) {
        command += ` ${FLAG_USER}`;
    }

    try {
        await CommandLine.execute(command);
        Log.i(LOGTAG, `Action correctly executed on systemd service "${id}"!`);
    } catch (error) {
        Log.e(
            LOGTAG,
            `Cannot execute action on systemd service "${id}": ${error.message}`,
        );
        throw error;
    }
};

/**
 * Merge the list of all Systemd services with the list of loaded ones.
 *
 * @param {Arrat} allServices - the list of all services (i.e. list-unit-files command)
 * @param {Array} loadedServices - the list of loaded services (i.e. list-units command)
 * @return {Array} the list of loaded services filled with the unloaded ones
 */
const mergeAllAndLoadedServices = (allServices, loadedServices) => {
    let services = [];
    const idToLoadedServiceMap = loadedServices.reduce((map, service) => {
        map[service.id] = service;
        return map;
    }, {});
    allServices.forEach((service) => {
        const loadedService = idToLoadedServiceMap[service.id];
        if (loadedService) {
            services.push(
                Object.assign(service, {
                    isActive: loadedService.isActive,
                    isRunning: loadedService.isRunning,
                }),
            );
        } else {
            services.push(service);
        }
    });
    return services;
};

const mergeLoadedAndUnitFileServices = (loadedServices, unitFileServices) => {
    const idToUnitFileServiceMap = unitFileServices.reduce((map, service) => {
        map[service.id] = service;
        return map;
    }, {});
    return filterServices(
        loadedServices.map((service) => {
            const unitFileService = idToUnitFileServiceMap[service.id];
            if (!unitFileService) {
                return service;
            }
            return Object.assign(service, {
                isEnabled: unitFileService.isEnabled,
                canBeEnabled: unitFileService.canBeEnabled,
            });
        }),
    );
};

const parseServices = (stdout, isUser = false, all = false) => {
    const rows = stdout.split(ROWS_SEPARATOR);
    const services = rows
        .slice(1, rows.indexOf(LIST_EMPTY_LINE))
        .filter((item) => item.length > 0)
        .map((item) => _parseService(item, isUser, all));
    return filterServices(services);
};

const _parseService = (stdout, isUser = false, all = false) => {
    stdout = stdout
        .replace("●", " ")
        .replace(/\s+/g, " ")
        .trim()
        .split(LIST_COLUMNS_SEPARATOR, 4);

    let service = {};
    service.id = stdout[LIST_INDEX_ID];
    service.name = service.id.substring(
        0,
        service.id.lastIndexOf(LIST_ID_NAME_SEPARATOR),
    );
    if (all) {
        service.isEnabled =
            stdout[LIST_INDEX_STATE].startsWith(STATUS_ENABLED) ||
            stdout[LIST_INDEX_STATE] === STATUS_GENERATED;
        service.canBeEnabled =
            stdout[LIST_INDEX_STATE].startsWith(STATUS_ENABLED) ||
            stdout[LIST_INDEX_STATE] === STATUS_DISABLED;
        service.isActive = false;
        service.isRunning = false;
    } else {
        service.isEnabled = stdout[LIST_INDEX_STATE] === STATUS_LOADED;
        service.canBeEnabled = false;
        service.isActive = stdout[LIST_INDEX_ACTIVE] === STATUS_ACTIVE;
        service.isRunning = stdout[LIST_INDEX_RUNNING] === STATUS_RUNNING;
    }
    service.isUser = isUser;

    return service;
};

/**
 * Filter Systemd services list, according to both the status and the priority list preferences.
 */
export const filterServices = (services) => {
    const priorityList = Settings.getSystemdServicesPriorityList();
    if (Settings.shouldFilterSystemdServicesByPriorityList()) {
        return services
            .filter((service) => _listContainsItem(priorityList, service))
            .sort((item1, item2) => _sortByRunningStatus(item1, item2));
    }
    return services
        .sort((item1, item2) => _sortByRunningStatus(item1, item2))
        .sort((item1, item2) => _sortByIdsPriority(priorityList, item1, item2));
};

const _sortByRunningStatus = (item1, item2) =>
    item1.isRunning === item2.isRunning
        ? _sortByActiveStatus(item1, item2)
        : item1.isRunning
        ? -1
        : 1;

const _sortByActiveStatus = (item1, item2) =>
    item1.isActive === item2.isActive ? 0 : item1.isActive ? -1 : 1;

const _parseServiceDetails = (stdout) => {
    const properties = stdout
        .split(ROWS_SEPARATOR)
        .filter((line) => line.length > 0)
        .reduce((map, line) => {
            const separator = line.indexOf("=");
            if (separator > -1) {
                map[line.substring(0, separator)] = line.substring(
                    separator + 1,
                );
            }
            return map;
        }, {});
    const startedAt = _formatTimestamp(properties.ActiveEnterTimestamp || "");
    const startedAtMonotonic = Number(
        properties.ActiveEnterTimestampMonotonic || 0,
    );

    if (!startedAt || startedAtMonotonic <= 0) {
        return ["Inicio: no disponible", "Tiempo: no disponible"];
    }

    return [
        `Inicio: ${startedAt}`,
        `Tiempo: ${_formatElapsedTime(startedAtMonotonic)}`,
    ];
};

const _formatElapsedTime = (startedAtMonotonic) => {
    let totalSeconds = Math.max(
        0,
        Math.floor((GLib.get_monotonic_time() - startedAtMonotonic) / 1000000),
    );
    const days = Math.floor(totalSeconds / 86400);
    totalSeconds %= 86400;
    const hours = Math.floor(totalSeconds / 3600);
    totalSeconds %= 3600;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const parts = [];

    if (days > 0) {
        parts.push(`${days}d`);
    }
    if (hours > 0 || parts.length > 0) {
        parts.push(`${hours}h`);
    }
    if (minutes > 0 || parts.length > 0) {
        parts.push(`${minutes}m`);
    }
    parts.push(`${seconds}s`);
    return parts.join(" ");
};

const _formatTimestamp = (timestamp) => {
    const match = timestamp.match(
        /(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})/,
    );
    return match ? `${match[1]} ${match[2]}` : timestamp.trim();
};

const _sortByIdsPriority = (priorityList, item1, item2) => {
    if (priorityList.length === 0) {
        return 0;
    }
    const item1IsPrioritised = _listContainsItem(priorityList, item1);
    const item2IsPrioritised = _listContainsItem(priorityList, item2);
    return item1IsPrioritised === item2IsPrioritised
        ? 0
        : item1IsPrioritised
        ? -1
        : 1;
};

const _listContainsItem = (list, item) =>
    list.includes(item.id) || list.includes(item.name);
