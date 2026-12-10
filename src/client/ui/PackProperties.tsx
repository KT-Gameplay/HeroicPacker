import * as React from 'react';

import Storage from '../utils/Storage';

import exporters from 'api/exporters';
import { getExporterByType } from 'api/exporters';
import { exporterAllowsScale, exporterAllowsTrim } from 'api/exporters/capabilities';
import { CHARACTER_FILE_FORMATS } from 'api/utils/Character';
import packers from 'api/packers';
import { getPackerByType } from 'api/packers';
import filters from '../filters';
import { getFilterByType } from '../filters';
import { BLEND_MODES, isBlendMode } from '../utils/BlendModes';

import I18 from '../locale/I18';

import { Observer, GLOBAL_EVENT } from '../Observer';
import type { PackOptions } from 'api/types';
import TypedObserver from 'TypedObserver';
import APP from 'client/APP';
import { pickProject, saveProject } from '../Project';
import type { CustomExporterData } from '../utils/ProjectFile';

const STORAGE_OPTIONS_KEY = "pack-options";
const STORAGE_CUSTOM_EXPORTER_KEY = "custom-exporter";

let INSTANCE:PackProperties = null;

interface Props {}

interface State {
	packer: string;
	hasStoredOrder: boolean;
}

class PackProperties extends React.Component<Props, State> {
	packOptions: PackOptions;
	private readonly fileNameRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly textureFormatRef: React.RefObject<HTMLSelectElement> = React.createRef();
	private readonly removeFileExtensionRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly prependFolderNameRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly scaleRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly fitToSizeRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly filterRef: React.RefObject<HTMLSelectElement> = React.createRef();
	private readonly blendModeRef: React.RefObject<HTMLSelectElement> = React.createRef();
	private readonly exporterRef: React.RefObject<HTMLSelectElement> = React.createRef();
	private readonly editCustomFormatRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly widthRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly heightRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly spritePaddingRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly borderPaddingRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly allowRotationRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly allowTrimRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly detectIdenticalRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly packerRef: React.RefObject<HTMLSelectElement> = React.createRef();
	private readonly packerMethodRef: React.RefObject<PackerMethods> = React.createRef();
	private readonly tightPackRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly sortExportedRowsRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly fixedSizeRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly powerOfTwoRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly trimModeRef: React.RefObject<HTMLSelectElement> = React.createRef();
	private readonly alphaThresholdRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly statsSIRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly optimizePNGRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly characterFileRef: React.RefObject<HTMLSelectElement> = React.createRef();
	private readonly characterFileRowRef: React.RefObject<HTMLTableRowElement> = React.createRef();
	private readonly modLayoutRef: React.RefObject<HTMLInputElement> = React.createRef();
	private readonly modLayoutRowRef: React.RefObject<HTMLTableRowElement> = React.createRef();

	constructor(props: Props) {
		super(props);

		INSTANCE = this;

		this.packOptions = this.loadOptions();
		this.loadCustomExporter();

		this.state = {
			packer: this.packOptions.packer,
			hasStoredOrder: APP.i.api.hasStoredOrder()
		};
	}

	override componentDidMount = () => {
		TypedObserver.storedOrderChanged.on(this.onStoredOrderChanged, this);

		this.updateEditCustomTemplateButton();
		this.updateCharacterFileRow();
		this.emitChanges();
	}

	override componentWillUnmount = () => {
		TypedObserver.storedOrderChanged.off(this.onStoredOrderChanged, this);
	}

	static get i() {
		return INSTANCE;
	}

	setOptions = (data: PackOptions) => {
		this.packOptions = this.applyOptionsDefaults(data);
		this.saveOptions();
		this.refreshPackOptions();
		this.updateEditCustomTemplateButton();
		this.updateCharacterFileRow();
		this.setState({packer: this.packOptions.packer});
		this.emitChanges();
	}

	loadCustomExporter = () => {
		let data = Storage.load(STORAGE_CUSTOM_EXPORTER_KEY);
		if(data) this.applyCustomExporter(data);
	}

	applyCustomExporter = (data: CustomExporterData) => {
		let exporter = getExporterByType("custom");
		exporter.allowTrim = data.allowTrim;
		exporter.allowRotation = data.allowRotation;
		exporter.fileExt = data.fileExt;
		exporter.content = data.content;
	}

	setCustomExporter = (data: CustomExporterData) => {
		this.applyCustomExporter(data);
		Storage.save(STORAGE_CUSTOM_EXPORTER_KEY, getExporterByType("custom"));
	}

	loadOptions = () => {
		return this.applyOptionsDefaults(Storage.load(STORAGE_OPTIONS_KEY));
	}

	applyOptionsDefaults = (data: PackOptions) => {
		if(!data) data = {};

		data.fileName = data.fileName || "texture";
		data.textureFormat = data.textureFormat || "png";
		data.removeFileExtension = data.removeFileExtension ?? true;
		data.prependFolderName = data.prependFolderName ?? true;
		data.scale = data.scale || 1;
		data.filter = getFilterByType(data.filter) ? data.filter : filters[0].type;
		data.previewBlendMode = isBlendMode(data.previewBlendMode) ? data.previewBlendMode : BLEND_MODES[0].name;
		data.exporter = getExporterByType(data.exporter) ? data.exporter : exporters[0].exporterName;
		if(!exporterAllowsScale(getExporterByType(data.exporter))) data.scale = 1;
		data.fitToSize = data.fitToSize ?? false;
		data.tightPack = data.tightPack ?? false;
		data.base64Export = false;
		data.width = data.width ?? 8192;
		data.height = data.height ?? 8192;
		data.fixedSize = data.fixedSize ?? false;
		data.powerOfTwo = data.powerOfTwo ?? false;
		data.spritePadding = data.spritePadding ?? 3;
		data.borderPadding = data.borderPadding ?? 1;
		data.allowRotation = data.allowRotation ?? false;
		data.allowTrim = data.allowTrim ?? true;
		data.trimMode = data.trimMode ?? "trim";
		data.optimizePNG = data.optimizePNG ?? true;
		data.characterFile = CHARACTER_FILE_FORMATS.some(item => item.type === data.characterFile) ? data.characterFile : "none";
		data.modLayout = data.modLayout ?? false;
		data.alphaThreshold = data.alphaThreshold ?? 0;
		data.detectIdentical = data.detectIdentical ?? true;
		data.sortExportedRows = data.sortExportedRows ?? true;
		data.repackUpdateFileName = data.repackUpdateFileName ?? true;
		data.statsSI = data.statsSI ?? 1024;
		var optimalPacker = getPackerByType("OptimalPacker");
		data.packer = getPackerByType(data.packer).packerName;
		data.packerMethod = data.packerMethod || optimalPacker.defaultMethod;

		let methodValid = false;
		let packer = getPackerByType(data.packer);
		if(packer) {
			let packerMethods = Object.keys(packer.methods);
			for(let method of packerMethods) {
				if(method === data.packerMethod) {
					methodValid = true;
					break;
				}
			}

			if(!methodValid) data.packerMethod = packer.defaultMethod;

			if(this.packerMethodRef?.current) {
				this.packerMethodRef.current.setValue(data.packerMethod);
			}
		}

		return data;
	}

	saveOptions = () => {
		Storage.save(STORAGE_OPTIONS_KEY, this.packOptions);
	}

	updatePackOptions = () => {
		let data:PackOptions = {};

		data.textureFormat = (this.textureFormatRef.current).value as "png" | "jpg";
		data.removeFileExtension = (this.removeFileExtensionRef.current).checked;
		data.prependFolderName = (this.prependFolderNameRef.current).checked;
		data.scale = Number((this.scaleRef.current).value);
		data.fitToSize = (this.fitToSizeRef.current).checked;
		data.filter = (this.filterRef.current).value;
		data.previewBlendMode = (this.blendModeRef.current).value;
		data.exporter = (this.exporterRef.current).value;
		data.fileName = (this.fileNameRef.current).value;
		data.width = Number((this.widthRef.current).value) || 0;
		data.height = Number((this.heightRef.current).value) || 0;
		data.fixedSize = (this.fixedSizeRef.current).checked;
		data.powerOfTwo = (this.powerOfTwoRef.current).checked;
		data.spritePadding = Number((this.spritePaddingRef.current).value) || 0;
		data.borderPadding = Number((this.borderPaddingRef.current).value) || 0;
		data.allowRotation = (this.allowRotationRef.current).checked;
		data.allowTrim = (this.allowTrimRef.current).checked;
		data.trimMode = (this.trimModeRef.current).value as "trim" | "crop";
		data.alphaThreshold = +(this.alphaThresholdRef.current).value;
		data.detectIdentical = (this.detectIdenticalRef.current).checked;
		data.sortExportedRows = (this.sortExportedRowsRef.current).checked;
		data.statsSI = Number((this.statsSIRef.current).value);
		data.packer = (this.packerRef.current).value;
		data.optimizePNG = (this.optimizePNGRef.current).checked;
		data.characterFile = (this.characterFileRef.current).value as PackOptions["characterFile"];
		data.modLayout = (this.modLayoutRef.current).checked;
		data.packerMethod = (this.packerMethodRef.current).value;
		data.tightPack = (this.tightPackRef.current).checked;

		this.packOptions = this.applyOptionsDefaults(data);

		TypedObserver.siUnitsChanged.emit(this.packOptions.statsSI);
	}

	refreshPackOptions = () => {
		(this.textureFormatRef.current).value = this.packOptions.textureFormat;
		(this.removeFileExtensionRef.current).checked = this.packOptions.removeFileExtension;
		(this.prependFolderNameRef.current).checked = this.packOptions.prependFolderName;
		(this.scaleRef.current).value = Number(this.packOptions.scale).toString();
		(this.fitToSizeRef.current).checked = this.packOptions.fitToSize;
		(this.filterRef.current).value = this.packOptions.filter;
		(this.blendModeRef.current).value = this.packOptions.previewBlendMode;
		(this.exporterRef.current).value = this.packOptions.exporter;
		(this.fileNameRef.current).value = this.packOptions.fileName;
		(this.widthRef.current).value = (Number(this.packOptions.width) || 0).toString();
		(this.heightRef.current).value = (Number(this.packOptions.height) || 0).toString();
		(this.fixedSizeRef.current).checked = this.packOptions.fixedSize;
		(this.powerOfTwoRef.current).checked = this.packOptions.powerOfTwo;
		(this.spritePaddingRef.current).value = (Number(this.packOptions.spritePadding) || 0).toString();
		(this.borderPaddingRef.current).value = (Number(this.packOptions.borderPadding) || 0).toString();
		(this.allowRotationRef.current).checked = this.packOptions.allowRotation;
		(this.allowTrimRef.current).checked = this.packOptions.allowTrim;
		(this.trimModeRef.current).value = this.packOptions.trimMode;
		(this.alphaThresholdRef.current).value = (this.packOptions.alphaThreshold || 0).toString();
		(this.detectIdenticalRef.current).checked = this.packOptions.detectIdentical;
		(this.sortExportedRowsRef.current).checked = this.packOptions.sortExportedRows;
		(this.statsSIRef.current).value = this.packOptions.statsSI.toString();
		(this.packerRef.current).value = this.packOptions.packer;
		(this.packerMethodRef.current).value = this.packOptions.packerMethod;
		(this.tightPackRef.current).checked = this.packOptions.tightPack;
		(this.optimizePNGRef.current).checked = this.packOptions.optimizePNG;
		(this.characterFileRef.current).value = this.packOptions.characterFile;
		(this.modLayoutRef.current).checked = this.packOptions.modLayout;
	}

	getPackOptions = () => {
		let data = Object.assign({}, this.packOptions);
		data.exporterCls = getExporterByType(data.exporter);
		data.packerCls = getPackerByType(data.packer);
		return data;
	}

	emitChanges = () => {
		TypedObserver.packOptionsChanged.emit(this.getPackOptions());
		TypedObserver.siUnitsChanged.emit(this.packOptions.statsSI);
	}

	onPackerChange = (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => {
		this.setState({packer: e.target.value});
		this.onPropChanged();
	}

	onPropChanged = () => {
		this.updatePackOptions();
		this.saveOptions();

		this.emitChanges();
	}

	applyExporterLimits = () => {
		let exporter = getExporterByType((this.exporterRef.current).value);
		let allowTrimInput = this.allowTrimRef.current;
		let allowRotationInput = this.allowRotationRef.current;

		const allowTrim = exporterAllowsTrim(exporter);

		let changed = (allowTrimInput.checked !== allowTrim) ||
						(allowRotationInput.checked !== exporter.allowRotation);

		allowTrimInput.checked = allowTrim;
		allowRotationInput.checked = exporter.allowRotation;
		allowRotationInput.disabled = (exporter.exporterName == "Packer");

		const scaleInput = this.scaleRef.current;
		const scaleDisabled = !exporterAllowsScale(exporter);
		if(scaleDisabled && Number(scaleInput.value) !== 1) {
			scaleInput.value = "1";
			changed = true;
		}
		scaleInput.disabled = scaleDisabled;
		this.fitToSizeRef.current.disabled = scaleDisabled;

		return changed;
	}

	onExporterChanged = () => {
		const doRefresh = this.applyExporterLimits();

		this.updateEditCustomTemplateButton();
		this.updateCharacterFileRow();

		this.onExporterPropChanged();
		if(doRefresh) this.onPropChanged();
	}

	updateEditCustomTemplateButton = () => {
		let exporter = getExporterByType(this.exporterRef.current.value);
		(this.editCustomFormatRef.current).style.visibility = exporter.exporterName === "custom" ? "visible" : "hidden";
	}

	updateCharacterFileRow = () => {
		let exporter = getExporterByType(this.exporterRef.current.value);
		const shown = exporter.exporterName === "Sparrow" || exporter.animateAtlas;
		(this.characterFileRowRef.current).style.display = shown ? "" : "none";
		(this.modLayoutRowRef.current).style.display = shown && this.characterFileRef.current.value !== "none" ? "" : "none";
	}

	setCharacterFile = (format: PackOptions["characterFile"]) => {
		(this.characterFileRef.current).value = format;
		this.onCharacterFileChanged();
	}

	onCharacterFileChanged = () => {
		this.updateCharacterFileRow();
		this.onExporterPropChanged();
	}

	onExporterPropChanged = () => {
		this.updatePackOptions();
		this.saveOptions();

		TypedObserver.packExporterChanged.emit(this.getPackOptions());
	}
	eventForceUpdate = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
		if(!e) return;

		if(e.code === "Enter" && e.ctrlKey) {
			this.onPropChanged();
			return;
		}

		let key = e.keyCode || e.which;
		if(key === 13) {
			this.onPropChanged();
		}
	}

	eventForceUpdateExporter = (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
		if(!e) return;

		if(e.code === "Enter" && e.ctrlKey) {
			this.onExporterPropChanged();
			return;
		}

		let key = e.keyCode || e.which;
		if(key === 13) {
			this.onExporterPropChanged();
		}
	}

	startExport = () => {
		Observer.emit(GLOBAL_EVENT.START_EXPORT);
	}

	editCustomExporter = () => {
		Observer.emit(GLOBAL_EVENT.SHOW_EDIT_CUSTOM_EXPORTER);
	}

	onStoredOrderChanged = (order: string[]) => {
		this.setState({hasStoredOrder: order !== null && order.length > 0});
	}

	override render() {
		let exporter = getExporterByType(this.packOptions.exporter);
		if(!exporter) return <span>Failed to load exporter, please reload the page, if issue persists, report it to the developer. Data: {JSON.stringify(this.packOptions)}</span>;
		let allowRotation = this.packOptions.allowRotation && exporter.allowRotation;
		let exporterRotationDisabled = !exporter.allowRotation;
		let exporterTrimDisabled = !exporterAllowsTrim(exporter);
		let allowTrim = this.packOptions.allowTrim && !exporterTrimDisabled;
		let exporterScaleDisabled = !exporterAllowsScale(exporter);

		return (
			<div className="props-list back-white">
				<div className="pack-properties-containter">
					<table>
						<tbody>
							<tr>
								<td colSpan={3} className="center-align">
									{I18.f("PROJECT")}
								</td>
							</tr>
							<tr>
								<td colSpan={3} className="center-align project-buttons">
									<div className="btn back-800 border-color-gray color-white" title={I18.f("PROJECT_OPEN_TITLE")} onClick={pickProject}>{I18.f("PROJECT_OPEN")}</div>
									<div className="btn back-800 border-color-gray color-white" title={I18.f("PROJECT_SAVE_TITLE")} onClick={saveProject}>{I18.f("PROJECT_SAVE")}</div>
								</td>
							</tr>
							<tr>
								<td colSpan={3} className="center-align">
									Export Options
								</td>
							</tr>
							<tr title={I18.f("FILE_NAME_TITLE")}>
								<td>{I18.f("FILE_NAME")}</td>
								<td><input ref={this.fileNameRef} className="border-color-gray" type="text" defaultValue={this.packOptions.fileName} onBlur={this.onExporterPropChanged} /></td>
								<td></td>
							</tr>
							<tr title={I18.f("TEXTURE_FORMAT_TITLE")}>
								<td>{I18.f("TEXTURE_FORMAT")}</td>
								<td>
									<select ref={this.textureFormatRef} className="border-color-gray" defaultValue={this.packOptions.textureFormat} onChange={this.onExporterChanged}>
										<option value="png">png</option>
										<option value="jpg">jpg</option>
									</select>
								</td>
								<td></td>
							</tr>
							<tr title={I18.f("REMOVE_FILE_EXT_TITLE")}>
								<td>{I18.f("REMOVE_FILE_EXT")}</td>
								<td><input ref={this.removeFileExtensionRef} className="border-color-gray" type="checkbox" defaultChecked={this.packOptions.removeFileExtension} onChange={this.onExporterPropChanged} /></td>
								<td></td>
							</tr>
							<tr title={I18.f("PREPEND_FOLDER_TITLE")}>
								<td>{I18.f("PREPEND_FOLDER")}</td>
								<td><input ref={this.prependFolderNameRef} className="border-color-gray" type="checkbox" defaultChecked={this.packOptions.prependFolderName} onChange={this.onExporterPropChanged} /></td>
								<td></td>
							</tr>
							<tr title={I18.f("FORMAT_TITLE")}>
								<td>{I18.f("FORMAT")}</td>
								<td>
									<select ref={this.exporterRef} className="border-color-gray" onChange={this.onExporterChanged} defaultValue={this.packOptions.exporter}>
									{exporters.map(node => {
										return (<option key={"exporter-" + node.exporterName} value={node.exporterName}>{node.exporterName}{node.beta ? " (BETA)" : ""}</option>)
									})}
									</select>
								</td>
								<td>
									<div className="edit-btn back-800" ref={this.editCustomFormatRef} onClick={this.editCustomExporter}></div>
								</td>
							</tr>
							<tr ref={this.characterFileRowRef} title={I18.f("CHARACTER_FILE_TITLE")} style={{display: exporter.exporterName === "Sparrow" || exporter.animateAtlas ? '' : 'none'}}>
								<td>{I18.f("CHARACTER_FILE")}</td>
								<td>
									<select ref={this.characterFileRef} className="border-color-gray" onChange={this.onCharacterFileChanged} defaultValue={this.packOptions.characterFile}>
										<option value="none">{I18.f("NONE")}</option>
										{CHARACTER_FILE_FORMATS.map(item => {
											return (<option key={"character-file-" + item.type} value={item.type}>{item.name}</option>)
										})}
									</select>
								</td>
								<td></td>
							</tr>
							<tr ref={this.modLayoutRowRef} title={I18.f("MOD_LAYOUT_TITLE")} style={{display: (exporter.exporterName === "Sparrow" || exporter.animateAtlas) && this.packOptions.characterFile !== "none" ? '' : 'none'}}>
								<td>{I18.f("MOD_LAYOUT")}</td>
								<td><input ref={this.modLayoutRef} className="border-color-gray" type="checkbox" defaultChecked={this.packOptions.modLayout} onChange={this.onExporterPropChanged} /></td>
								<td></td>
							</tr>
							<tr>
								<td colSpan={3} className="center-align">
									<div className="btn back-800 border-color-gray color-white" onClick={this.startExport}>{I18.f("EXPORT")}</div>
								</td>
							</tr>
							<tr>
								<td colSpan={3} className="center-align">
									Pack Options
								</td>
							</tr>

							<tr title={I18.f("WIDTH_TITLE")}>
								<td>{I18.f("WIDTH")}</td>
								<td><input ref={this.widthRef} type="number" min="0" className="border-color-gray" defaultValue={this.packOptions.width} onBlur={this.onPropChanged} onKeyDown={this.eventForceUpdate}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("HEIGHT_TITLE")}>
								<td>{I18.f("HEIGHT")}</td>
								<td><input ref={this.heightRef} type="number" min="0" className="border-color-gray" defaultValue={this.packOptions.height} onBlur={this.onPropChanged} onKeyDown={this.eventForceUpdate}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("PADDING_TITLE")}>
								<td>{I18.f("PADDING")}</td>
								<td><input ref={this.spritePaddingRef} type="number" className="border-color-gray" defaultValue={this.packOptions.spritePadding} min="0" onInput={this.onPropChanged} onKeyDown={this.eventForceUpdate}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("EXTRUDE_TITLE")}>
								<td>{I18.f("EXTRUDE")}</td>
								<td><input ref={this.borderPaddingRef} type="number" className="border-color-gray" defaultValue={this.packOptions.borderPadding} min="0" onInput={this.onPropChanged} onKeyDown={this.eventForceUpdate}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("ALLOW_ROTATION_TITLE")}>
								<td>{I18.f("ALLOW_ROTATION")}</td>
								<td><input ref={this.allowRotationRef} type="checkbox" className="border-color-gray" onChange={this.onPropChanged} defaultChecked={allowRotation} disabled={exporterRotationDisabled} /></td>
								<td></td>
							</tr>
							<tr title={I18.f("ALLOW_TRIM_TITLE")}>
								<td>{I18.f("ALLOW_TRIM")}</td>
								<td><input ref={this.allowTrimRef} type="checkbox" className="border-color-gray" onChange={this.onPropChanged} defaultChecked={allowTrim}  disabled={exporterTrimDisabled} /></td>
								<td></td>
							</tr>
							<tr title={I18.f("DETECT_IDENTICAL_TITLE")}>
								<td>{I18.f("DETECT_IDENTICAL")}</td>
								<td><input ref={this.detectIdenticalRef} type="checkbox" className="border-color-gray" onChange={this.onPropChanged} defaultChecked={this.packOptions.detectIdentical}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("PACKER_TITLE")}>
								<td>{I18.f("PACKER")}</td>
								<td>
									<select ref={this.packerRef} className="border-color-gray" onChange={this.onPackerChange} defaultValue={this.packOptions.packer}>
									{packers.map(node => {
										return (<option key={"packer-" + node.packerName} defaultValue={node.packerName}>{node.packerName}</option>)
									})}
									</select>
								</td>
								<td></td>
							</tr>
							<tr title={I18.f("PACKER_METHOD_TITLE")}>
								<td>{I18.f("PACKER_METHOD")}</td>
								<td><PackerMethods ref={this.packerMethodRef} packer={this.state.packer} defaultMethod={this.packOptions.packerMethod} handler={this.onPropChanged}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("TIGHT_PACK_TITLE")}>
								<td>{I18.f("TIGHT_PACK")}</td>
								<td><input ref={this.tightPackRef} type="checkbox" className="border-color-gray" onChange={this.onPropChanged} defaultChecked={this.packOptions.tightPack}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("SCALE_TITLE")}>
								<td>{I18.f("SCALE")}</td>
								<td><input ref={this.scaleRef} type="number" min="0" className="border-color-gray" defaultValue={this.packOptions.scale} onBlur={this.onPropChanged} disabled={exporterScaleDisabled}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("FIT_TO_SIZE_TITLE")}>
								<td>{I18.f("FIT_TO_SIZE")}</td>
								<td><input ref={this.fitToSizeRef} type="checkbox" className="border-color-gray" onChange={this.onPropChanged} defaultChecked={this.packOptions.fitToSize} disabled={exporterScaleDisabled}/></td>
								<td></td>
							</tr>
							<tr>
								<td colSpan={3} className="center-align">
									Advanced
								</td>
							</tr>

							<tr title={I18.f("CLEAR_STORED_ORDER_TITLE")}>
								<td colSpan={3} className="center-align">
									{
										this.state.hasStoredOrder ?
											<div className="btn back-800 border-color-gray color-white" onClick={APP.i.api.clearOrder}>{I18.f("CLEAR_STORED_ORDER")}</div> :
											<></>
									}
								</td>
							</tr>

							<tr title={I18.f("SORT_EXPORT_TITLE")}>
								<td>{I18.f("SORT_EXPORT")}</td>
								<td><input ref={this.sortExportedRowsRef} type="checkbox" className="border-color-gray" onChange={this.onExporterChanged} defaultChecked={this.packOptions.sortExportedRows} /></td>
								<td></td>
							</tr>

							<tr title={I18.f("FIXED_SIZE_TITLE")}>
								<td>{I18.f("FIXED_SIZE")}</td>
								<td><input ref={this.fixedSizeRef} type="checkbox" className="border-color-gray" onChange={this.onPropChanged} defaultChecked={this.packOptions.fixedSize} /></td>
								<td></td>
							</tr>
							<tr title={I18.f("POWER_OF_TWO_TITLE")}>
								<td>{I18.f("POWER_OF_TWO")}</td>
								<td><input ref={this.powerOfTwoRef} type="checkbox" className="border-color-gray" onChange={this.onPropChanged} defaultChecked={this.packOptions.powerOfTwo} /></td>
								<td></td>
							</tr>
							<tr title={I18.f("OPTIMIZE_PNG_TITLE")}>
								<td>{I18.f("OPTIMIZE_PNG")}</td>
								<td><input ref={this.optimizePNGRef} type="checkbox" className="border-color-gray" onChange={this.onExporterPropChanged} defaultChecked={this.packOptions.optimizePNG}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("TRIM_MODE_TITLE")}>
								<td>{I18.f("TRIM_MODE")}</td>
								<td>
									<select ref={this.trimModeRef} className="border-color-gray" onChange={this.onPropChanged} defaultValue={this.packOptions.trimMode} disabled={exporterTrimDisabled || !this.packOptions.allowTrim}>
										<option value="trim">trim</option>
										<option value="crop">crop</option>
									</select>
								</td>
								<td></td>
							</tr>
							<tr title={I18.f("ALPHA_THRESHOLD_TITLE")}>
								<td>{I18.f("ALPHA_THRESHOLD")}</td>
								<td><input ref={this.alphaThresholdRef} type="number" className="border-color-gray" defaultValue={this.packOptions.alphaThreshold} min="0" max="255" onBlur={this.onPropChanged} onKeyDown={this.eventForceUpdate}/></td>
								<td></td>
							</tr>
							<tr title={I18.f("FILTER_TITLE")}>
								<td>{I18.f("FILTER")}</td>
								<td>
									<select ref={this.filterRef} className="border-color-gray" onChange={this.onExporterChanged} defaultValue={this.packOptions.filter}>
										{filters.map(node => {
											return (<option key={"filter-" + node.type} defaultValue={node.type}>{node.type}</option>)
										})}
									</select>
								</td>
								<td></td>
							</tr>
							<tr title={I18.f("BLEND_MODE_TITLE")}>
								<td>{I18.f("BLEND_MODE")}<div className="option-note">{I18.f("PREVIEW_ONLY")}</div></td>
								<td>
									<select ref={this.blendModeRef} className="border-color-gray" onChange={this.onExporterPropChanged} defaultValue={this.packOptions.previewBlendMode}>
										{BLEND_MODES.map(mode => {
											return (<option key={"blend-mode-" + mode.name} value={mode.name}>{mode.name}</option>)
										})}
									</select>
								</td>
								<td></td>
							</tr>
							<tr title={I18.f("STATS_SI_TITLE")}>
								<td>{I18.f("STATS_SI")}</td>
								<td><input ref={this.statsSIRef} type="number" className="border-color-gray" defaultValue={this.packOptions.statsSI} min="0" onBlur={this.onExporterPropChanged} onChange={this.onExporterPropChanged} onKeyDown={this.eventForceUpdateExporter}/></td>
								<td></td>
							</tr>
						</tbody>
					</table>
				</div>
			</div>
		);
	}
}

interface PackerMethodsProps {
	packer: string;
	defaultMethod: string;
	handler: (e: React.ChangeEvent<HTMLSelectElement | HTMLInputElement>) => void;
}

class PackerMethods extends React.Component<PackerMethodsProps, {
	value: string;
}> {
	selectRef: React.RefObject<HTMLSelectElement> = React.createRef();
	value: string;

	constructor(props: PackerMethodsProps) {
		super(props);

		this.value = this.props.defaultMethod;
		this.state = {value: this.value};
	}

	setValue(val: string) {
		this.value = val;
		this.setState({value: val});
	}

	onChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
		this.value = e.target.value;
		this.setState({value: this.value});
		this.props.handler(e);
	}

	override render() {
		let packerCls = getPackerByType(this.props.packer);

		if(!packerCls) {
			throw new Error("Unknown packer " + this.props.packer);
		}

		let items = [];

		let methods = Object.keys(packerCls.methods);
		for(let item of methods) {
			items.push(<option value={item} key={"packer-method-" + item}>{item}</option>);
		}

		return (
			<select ref={this.selectRef} onChange={this.onChange} className="border-color-gray" value={this.state.value}>{items}</select>
		)
	}
}

export default PackProperties;
