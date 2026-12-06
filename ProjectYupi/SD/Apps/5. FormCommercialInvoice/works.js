sap.ui.define([
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/Fragment",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (MessageToast, MessageBox, Fragment, JSONModel, Filter, FilterOperator) {
    "use strict";

    var _oDialog = null;
    var _oTargetContext = null;
    var _oODataModel = null;
    var _oEditFlow = null;

    // Fallback namespace sesuai service projection komersial invoice
    var FALLBACK_SERVICE_NAMESPACE = "com.sap.gateway.srvd.ztest_sd_ui_cominv.v0001";

    function _getServiceNamespace(oModel) {
        try {
            var oMetaModel = oModel && oModel.getMetaModel && oModel.getMetaModel();
            var oMetaData = oMetaModel && oMetaModel.getData && oMetaModel.getData();
            if (oMetaData) {
                var aKeys = Object.keys(oMetaData);
                for (var i = 0; i < aKeys.length; i++) {
                    var sKey = aKeys[i];
                    if (sKey && sKey.indexOf(".") > -1 && !sKey.startsWith("$")) {
                        return sKey.substring(0, sKey.lastIndexOf("."));
                    }
                }
            }
        } catch (e) {
            // Gunakan fallback jika MetaModel belum tersedia
        }
        return FALLBACK_SERVICE_NAMESPACE;
    }

    function _safeStr(vVal) {
        return vVal === null || vVal === undefined ? "" : String(vVal);
    }

    function _maxLen(vVal, iMax) {
        var sTrimmed = _safeStr(vVal).trim();
        if (typeof iMax !== "number" || iMax < 0) {
            return sTrimmed;
        }
        return sTrimmed.length > iMax ? sTrimmed.substring(0, iMax) : sTrimmed;
    }

    function _toDecimalStr(vVal, iScale) {
        var nNum = Number(vVal);
        if (isNaN(nNum)) {
            nNum = 0;
        }
        if (typeof iScale === "number" && iScale >= 0) {
            return nNum.toFixed(iScale);
        }
        return String(nNum);
    }

    // OData V4 Edm.Date: kembalikan "YYYY-MM-DD" jika valid, atau null jika kosong/invalid
    function _formatDats(vDate) {
        if (!vDate) {
            return null;
        }
        var oDate = vDate instanceof Date ? vDate : new Date(vDate);
        if (isNaN(oDate.getTime())) {
            return null;
        }
        var sYear = String(oDate.getFullYear());
        var sMonth = String(oDate.getMonth() + 1).padStart(2, "0");
        var sDay = String(oDate.getDate()).padStart(2, "0");
        return sYear + "-" + sMonth + "-" + sDay;
    }

    // Sesuai tipe abap.numc(4): 0010, 0020, dst.
    function _toNumc4(iIndex) {
        return String((iIndex + 1) * 10).padStart(4, "0");
    }

    function _buildParameterValues(oData) {
        var sDocIndo = _maxLen(oData.zdoc_number_ci_indo, 10);
        var aItems = Array.isArray(oData.items) ? oData.items : [];

        var aDeepItems = aItems.map(function (oItem, iIdx) {
            return {
                zdoc_number_ci_indo: sDocIndo,
                zdoc_number_ci_indo_item: _toNumc4(iIdx),
                zdelivery_number: _maxLen(oItem.Delivery, 10),
                zdelivery_item: _maxLen(oItem.DeliveryItem, 6),
                zproduct: _maxLen(oItem.Product, 18),
                zproduct_desc: _maxLen(oItem.ProductDesc, 60),
                zquantity: _toDecimalStr(oItem.Quantity, 3),
                zbaseunit: _maxLen(oItem.UoM, 3),
                zcif_int_price: _toDecimalStr(oItem.CIFInt),
                zfob_int_price: _toDecimalStr(oItem.FOBInt),
                zcif_indo_price: _toDecimalStr(oItem.CIFIndo),
                zfob_indo_price: _toDecimalStr(oItem.FOBIndo),
                zcurrency: _maxLen(oItem.Currency, 5),
                zref_po_country: _maxLen(oItem.POCountry, 10),
                zconsealtara: _maxLen(oItem.ConSealTara, 20)
            };
        });

        return [
            { name: "zdoc_number_ci_indo", value: sDocIndo },
            { name: "zdoc_date_ci_indo", value: _formatDats(oData.DocumentDate) },
            { name: "zdoc_number_ci_int", value: _maxLen(oData.zdoc_number_ci_int, 10) },
            { name: "zsoldtoparty", value: _maxLen(oData.soldToParty, 10) },
            { name: "zshiptoparty", value: _maxLen(oData.shipToParty, 10) },
            { name: "zcont_type", value: _maxLen(oData.cont_type, 40) },
            { name: "zcont_seal_1", value: _maxLen(oData.cont1, 500) },
            { name: "zcont_seal_2", value: _maxLen(oData.cont2, 500) },
            { name: "zheader_note", value: _maxLen(oData.header, 500) },
            { name: "zfooter_note", value: _maxLen(oData.footer, 500) },
            { name: "zfooter_note_pl", value: _maxLen(oData.footerPL, 500) },
            { name: "_Items", value: aDeepItems }
        ];
    }

    function _extractErrorMessage(oError) {
        if (!oError) {
            return "Gagal memanggil action createData.";
        }
        if (oError.error && oError.error.message) {
            return oError.error.message;
        }
        return oError.message || "Gagal memanggil action createData.";
    }

    var oPopupController = {
        onSaveCustomPopup: async function () {
            var oModel = _oDialog && _oDialog.getModel("popupModel");
            var oData = oModel ? oModel.getData() : {};

            if (!_oODataModel || !_oTargetContext || !_oEditFlow) {
                MessageBox.error("Context, EditFlow, atau OData model tidak ditemukan.");
                return;
            }

            var sNamespace = _getServiceNamespace(_oODataModel);
            var sActionName = sNamespace + ".createData";
            var aParameterValues = _buildParameterValues(oData);

            _oDialog.setBusy(true);
            try {
                await _oEditFlow.invokeAction(sActionName, {
                    contexts: _oTargetContext,
                    model: _oODataModel,
                    parameterValues: aParameterValues,
                    skipParameterDialog: true
                });

                _oDialog.setBusy(false);
                MessageToast.show("Data berhasil diproses.");
                _oODataModel.refresh();
                _oDialog.close();
            } catch (oError) {
                _oDialog.setBusy(false);
                console.error("Error invokeAction createData:", oError);
                MessageBox.error(_extractErrorMessage(oError));
            }
        },

        onDeleteCustomPopup: async function () {
            var oModel = _oDialog && _oDialog.getModel("popupModel");
            var oData = oModel ? oModel.getData() : {};

            MessageBox.confirm(
                "Apakah Anda yakin ingin menghapus data ini?",
                {
                    title: "Konfirmasi Hapus",
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    emphasizedAction: MessageBox.Action.NO,
                    onClose: function (sAction) {
                        if (sAction === MessageBox.Action.YES) {
                            console.log("Data yang akan dihapus:", oData);
                            MessageToast.show("Menghapus data...");

                            if (_oDialog) {
                                _oDialog.close();
                            }
                        }
                    }
                }
            );
        },

        onCloseCustomPopup: function () {
            if (_oDialog) {
                _oDialog.close();
            }
        }
    };

    function _buildOrFilter(aFilters) {
        if (!aFilters || aFilters.length === 0) {
            return null;
        }
        return aFilters.length > 1
            ? new Filter({ filters: aFilters, and: false })
            : aFilters[0];
    }

    function _hasValue(vVal) {
        if (vVal === null || vVal === undefined) {
            return false;
        }
        if (typeof vVal === "string") {
            return vVal.trim() !== "";
        }
        return true;
    }

    function _pickFirstValue(aSources, aFieldNames, vDefault) {
        for (var i = 0; i < aSources.length; i++) {
            var oSrc = aSources[i];
            if (!oSrc) {
                continue;
            }
            for (var j = 0; j < aFieldNames.length; j++) {
                var vVal = oSrc[aFieldNames[j]];
                if (_hasValue(vVal)) {
                    return vVal;
                }
            }
        }
        return vDefault !== undefined ? vDefault : "";
    }

    return {
        CreateData: function (oContext, aSelectedContexts) {
            var that = this;

            if (!aSelectedContexts || aSelectedContexts.length === 0) {
                MessageToast.show("Pilih minimal satu baris terlebih dahulu!");
                return;
            }

            _oODataModel = (that && that.getExtensionAPI && that.getExtensionAPI().getModel && that.getExtensionAPI().getModel()) || aSelectedContexts[0].getModel();
            _oTargetContext = aSelectedContexts[0];
            _oEditFlow = (that && that.editFlow) ||
                (that && that.getExtensionAPI && that.getExtensionAPI().getEditFlow && that.getExtensionAPI().getEditFlow()) ||
                null;
            var oODataModel = _oODataModel;

            var aRequestPromises = aSelectedContexts.map(function (oCtx) {
                return oCtx.requestObject().catch(function () {
                    return oCtx.getObject();
                });
            });

            Promise.all(aRequestPromises).then(function (aRows) {
                var aRowFilters = aRows.map(function (oRow) {
                    var sDocNum = _safeStr(oRow.zdoc_number_ci_indo).trim();
                    var sDelivNum = _safeStr(oRow.DeliveryDocument || oRow.zdelivery_number).trim();

                    if (sDocNum) {
                        return new Filter("zdoc_number_ci_indo", FilterOperator.EQ, sDocNum);
                    }
                    if (sDelivNum) {
                        return new Filter("DeliveryDocument", FilterOperator.EQ, sDelivNum);
                    }
                    return null;
                }).filter(Boolean);

                var oCombinedFilter = _buildOrFilter(aRowFilters);

                var oItemBinding = oODataModel.bindList(
                    "/ztest_sd_i_itemchoose",
                    null,
                    null,
                    oCombinedFilter
                );

                return oItemBinding.requestContexts(0, 1000).then(function (aItemContexts) {
                    return Promise.all(aItemContexts.map(function (oItemCtx) {
                        return oItemCtx.requestObject();
                    }));
                }).then(function (aCdsItems) {
                    if (!aCdsItems || aCdsItems.length === 0) {
                        MessageBox.warning("Tidak ada data item yang ditemukan dari query.");
                        return;
                    }

                    var oUniqueShipTo = new Set(
                        aCdsItems
                            .map(function (oItem) {
                                return _safeStr(oItem.shipToParty || oItem.shiptoparty).trim();
                            })
                            .filter(Boolean)
                    );

                    if (oUniqueShipTo.size > 1) {
                        MessageBox.warning(
                            "Data hanya bisa diproses jika Ship To Party dari semua data hasil query sama."
                        );
                        return;
                    }

                    var oUniqueDocTo = new Set(
                        aCdsItems
                            .map(function (oItem) {
                                return _safeStr(oItem.zdoc_number_ci_indo).trim();
                            })
                            .filter(Boolean)
                    );

                    if (oUniqueDocTo.size > 1) {
                        MessageBox.warning(
                            "Data hanya bisa diproses jika Document dari semua data hasil query sama."
                        );
                        return;
                    }
                    console.log(aCdsItems)
                    var aItemsData = aCdsItems.map(function (oItem) {
                        return {
                            Delivery: oItem.DeliveryDocument || "",
                            DeliveryItem: oItem.DeliveryDocumentItem || "",
                            Product: oItem.Product || "",
                            ProductDesc: oItem.DeliveryDocumentItemText || "",
                            Quantity: oItem.OriginalDeliveryQuantity || "0.00",
                            UoM: oItem.BaseUnit || "",
                            Currency: oItem.TransactionCurrency || "",
                            CIFInt: oItem.zcif_int_price || "0.00",
                            FOBInt: oItem.zfob_int_price || "0.00",
                            CIFIndo: oItem.zcif_indo_price || "0.00",
                            FOBIndo: oItem.zfob_indo_price || "0.00",
                            POCountry: oItem.YY1_ReferenceDocument_DLI || "",
                            ConSealTara: oItem.zconsealtara || ""
                        };
                    });

                    var aPrioritizedItems = aCdsItems.slice().sort(function (a, b) {
                        var aHasDoc = _hasValue(a && a.zdoc_number_ci_indo) ? 0 : 1;
                        var bHasDoc = _hasValue(b && b.zdoc_number_ci_indo) ? 0 : 1;
                        return aHasDoc - bHasDoc;
                    });

                    var sDocDate = _pickFirstValue(aPrioritizedItems, ["zdoc_date_ci_indo", "DocumentDate"], null);
                    var oParsedDate = null;
                    if (sDocDate) {
                        var oTmpDate = new Date(sDocDate);
                        if (!isNaN(oTmpDate.getTime())) {
                            oParsedDate = oTmpDate;
                        }
                    }

                    var oData = {
                        zdoc_number_ci_indo: _pickFirstValue(aPrioritizedItems, ["zdoc_number_ci_indo"], ""),
                        DocumentDate: oParsedDate,
                        zdoc_number_ci_int: _pickFirstValue(aPrioritizedItems, ["zdoc_number_ci_int"], ""),
                        soldToParty: _pickFirstValue(aPrioritizedItems, ["soldToParty", "SoldToParty", "soldtoparty"], ""),
                        shipToParty: _pickFirstValue(aPrioritizedItems, ["shipToParty", "ShipToParty", "shiptoparty"], ""),
                        cont_type: _pickFirstValue(aPrioritizedItems, ["zcont_type", "cont_type"], ""),
                        cont1: _pickFirstValue(aPrioritizedItems, ["zcont_seal_1", "cont1"], ""),
                        cont2: _pickFirstValue(aPrioritizedItems, ["zcont_seal_2", "cont2"], ""),
                        header: _pickFirstValue(aPrioritizedItems, ["zheader_note", "header"], ""),
                        footer: _pickFirstValue(aPrioritizedItems, ["zfooter_note", "footer"], ""),
                        footerPL: _pickFirstValue(aPrioritizedItems, ["zfooter_note_pl", "footerPL"], ""),
                        items: aItemsData
                    };

                    var oView = that && that.getRouting && that.getRouting().getView ? that.getRouting().getView() : null;

                    if (!_oDialog) {
                        Fragment.load({
                            id: oView ? oView.getId() : undefined,
                            name: "commericalinvoicetesting.commercialinvoicetesting.ext.Fragment.CustomPopup",
                            controller: oPopupController
                        }).then(function (oDialog) {
                            _oDialog = oDialog;
                            if (oView && oView.addDependent) {
                                oView.addDependent(_oDialog);
                            }
                            _oDialog.setModel(new JSONModel(oData), "popupModel");
                            _oDialog.open();
                        }).catch(function (oError) {
                            console.error("Gagal load popup:", oError);
                            MessageBox.error("Gagal membuka popup: " + ((oError && oError.message) || ""));
                        });
                    } else {
                        _oDialog.setModel(new JSONModel(oData), "popupModel");
                        _oDialog.open();
                    }
                });
            }).catch(function (oError) {
                console.error("Gagal mengambil data OData V4:", oError);
                MessageBox.error("Terjadi kesalahan saat mengambil data detail.");
            });
        }
    };
});